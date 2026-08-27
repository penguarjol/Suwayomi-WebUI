/*
 * Copyright (C) Contributors to the Suwayomi project
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */

import gql from 'graphql-tag';
import { supabase } from '@/lib/SupabaseClient.ts';
import { requestManager } from '@/lib/requests/RequestManager.ts';
import {
    type ProgressEntry,
    type ProgressPosition,
    type ProgressRef,
    engineProgressRef,
    progressRowToEntry,
    toProgressWrite,
} from '@/features/catalog/ContentProgress.ts';

/**
 * Per-user reading progress (multi-tenancy, ADR-0005). The engine's
 * chapter read-state is GLOBAL/shared, so each user's real progress lives in
 * Supabase (`user_chapter_progress`, RLS). We overlay the per-user values onto
 * the Apollo cache after each fetch so every consumer (chapter list + reader
 * resume) shows THIS user's progress without per-component changes, and the
 * reader writes progress back to Supabase as the user reads.
 *
 * Progress is keyed by catalog ref rather than engine integer ids, so a book
 * and a manga chapter share one table and one code path. The engine helpers
 * below are thin wrappers that build an engine ref.
 */

/** Columns to request when the generalized catalog-ref columns are available. */
const REF_COLUMNS =
    'content_type, source_kind, work_external_id, chapter_external_id, manga_id, chapter_id, last_page_read, is_read, locator, updated_at';
const LEGACY_COLUMNS = 'manga_id, chapter_id, last_page_read, is_read, updated_at';

const PROGRESS_FRAGMENT = gql`
    fragment NexusUserProgress on ChapterType {
        isRead
        lastPageRead
    }
`;

const getCache = () => requestManager.graphQLClient.client.cache;

function overlayChapter(chapterId: number, isRead: boolean, lastPageRead: number) {
    const cache = getCache();
    cache.writeFragment({
        id: cache.identify({ __typename: 'ChapterType', id: chapterId }),
        fragment: PROGRESS_FRAGMENT,
        data: { __typename: 'ChapterType', id: chapterId, isRead, lastPageRead },
    });
}

/**
 * Reads progress rows, degrading to the pre-migration column set so a WebUI
 * deploy that lands before the migration keeps working rather than erroring.
 */
async function selectProgress(
    build: (columns: string) => PromiseLike<{ data: unknown[] | null; error: unknown }>,
): Promise<ProgressEntry[]> {
    let result = await build(REF_COLUMNS);
    if (result.error) {
        result = await build(LEGACY_COLUMNS);
    }
    if (result.error) {
        throw new Error(`user_chapter_progress read failed: ${JSON.stringify(result.error)}`);
    }

    return (result.data ?? []).map((row) => progressRowToEntry(row as never)).filter((e): e is ProgressEntry => !!e);
}

/**
 * Load this user's progress for the given chapters and overlay it onto the
 * Apollo cache. Chapters with no per-user row are set unread (per-user
 * isolation: another user's read state must not leak in).
 */
export async function applyUserProgress(chapterIds: number[]): Promise<void> {
    if (!chapterIds.length) return;
    try {
        const entries = await selectProgress((columns) =>
            supabase.from('user_chapter_progress').select(columns).in('chapter_id', chapterIds),
        );

        const byId = new Map(entries.map((entry) => [Number(entry.chapterExternalId), entry]));
        for (const id of chapterIds) {
            const progress = byId.get(id);
            overlayChapter(id, progress?.isRead ?? false, progress?.lastPageRead ?? 0);
        }
    } catch {
        // Engine values remain if Supabase is unreachable; reading still works.
    }
}

/**
 * Manga ids the user has read most recently (for the "Continue Reading" rail),
 * de-duplicated and ordered most-recent-first.
 */
export async function getInProgressMangaIds(limit = 12): Promise<number[]> {
    try {
        const entries = await selectProgress((columns) =>
            supabase.from('user_chapter_progress').select(columns).order('updated_at', { ascending: false }).limit(60),
        );

        // Engine-only: the caller resolves these against engine manga nodes.
        const engineIds = entries
            .filter((entry) => entry.ref.sourceKind === 'engine')
            .map((entry) => entry.ref.externalId);

        return [...new Set(engineIds)].slice(0, limit).map(Number);
    } catch {
        return [];
    }
}

/**
 * Clear this user's entire reading history (per-user progress). Empties the
 * History screen and the Continue Reading rail. RLS limits the delete to the
 * caller's own rows.
 */
export async function clearUserHistory(): Promise<boolean> {
    try {
        const { data: userData } = await supabase.auth.getUser();
        const uid = userData.user?.id;
        if (!uid) return false;
        const { error } = await supabase.from('user_chapter_progress').delete().eq('user_id', uid);
        if (error) throw error;
        return true;
    } catch {
        return false;
    }
}

/**
 * Persist progress for any content type. Falls back to the engine-only
 * `set_chapter_progress` RPC when `set_content_progress` is not present yet, so
 * a WebUI deploy ahead of the migration still records progress.
 */
export async function writeContentProgress(ref: ProgressRef, position: ProgressPosition): Promise<void> {
    const { error } = await supabase.rpc('set_content_progress', toProgressWrite(ref, position));

    if (error && ref.sourceKind === 'engine') {
        await supabase.rpc('set_chapter_progress', {
            p_manga_id: Number(ref.workExternalId),
            p_chapter_id: Number(ref.chapterExternalId),
            p_chapter_index: ref.chapterIndex,
            p_last_page_read: position.page ?? 0,
            p_is_read: position.isRead,
        });
    } else if (error) {
        throw error;
    }

    // A completed chapter counts toward the daily reading streak. Fire-and-
    // forget — the streak is a retention nicety, never blocks progress.
    if (position.isRead) {
        supabase.rpc('touch_reading_streak').then(undefined, () => {});
    }
}

/**
 * This user's stored position for one content ref, or null when it has never
 * been opened. Used by the text reader to resume from a locator.
 */
export async function getContentProgress(ref: ProgressRef): Promise<ProgressEntry | null> {
    try {
        const entries = await selectProgress((columns) =>
            supabase
                .from('user_chapter_progress')
                .select(columns)
                .eq('source_kind', ref.sourceKind)
                .eq('work_external_id', ref.workExternalId)
                .eq('chapter_external_id', ref.chapterExternalId)
                .limit(1),
        );
        return entries[0] ?? null;
    } catch {
        // Resuming is a convenience; a failure opens the book at the start.
        return null;
    }
}

/** Persist this user's progress for an engine chapter and overlay it immediately. */
export async function writeUserProgress(
    mangaId: number,
    chapterId: number,
    sourceOrder: number,
    lastPageRead: number,
    isRead: boolean,
): Promise<void> {
    overlayChapter(chapterId, isRead, lastPageRead); // optimistic
    try {
        await writeContentProgress(engineProgressRef(mangaId, chapterId, sourceOrder), {
            page: lastPageRead,
            isRead,
        });
    } catch {
        // Optimistic overlay stands; the engine write (still performed) is the
        // shared fallback. Next fetch reconciles from Supabase.
    }
}

export interface HistoryRef {
    chapterId: number;
    /** Per-user last-read time as Unix seconds (engine `lastReadAt` format). */
    lastReadUnix: number;
}

/**
 * This user's reading history as engine chapter ids + per-user timestamps,
 * newest first. The History screen resolves these ids to engine chapter nodes
 * so it shows THIS user's history, not the engine's global shared read-state.
 */
export async function getUserHistoryRefs(limit = 200): Promise<HistoryRef[]> {
    try {
        const entries = await selectProgress((columns) =>
            supabase
                .from('user_chapter_progress')
                .select(columns)
                .order('updated_at', { ascending: false })
                .limit(limit),
        );

        return entries
            .filter((entry) => entry.ref.sourceKind === 'engine')
            .map((entry) => ({
                chapterId: Number(entry.chapterExternalId),
                lastReadUnix: entry.updatedUnix,
            }));
    } catch {
        return [];
    }
}

/** This user's reading history across every format, newest first. */
export async function getContentHistory(limit = 200): Promise<ProgressEntry[]> {
    try {
        return await selectProgress((columns) =>
            supabase
                .from('user_chapter_progress')
                .select(columns)
                .order('updated_at', { ascending: false })
                .limit(limit),
        );
    } catch {
        return [];
    }
}

export interface ReadingStreak {
    current: number;
    longest: number;
    lastReadDate: string | null;
}

/** This user's reading streak (own-row read via RLS). */
export async function getMyStreak(): Promise<ReadingStreak> {
    try {
        const uid = (await supabase.auth.getUser()).data.user?.id;
        if (!uid) return { current: 0, longest: 0, lastReadDate: null };
        const { data } = await supabase
            .from('user_streaks')
            .select('current_streak, longest_streak, last_read_date')
            .eq('user_id', uid)
            .maybeSingle();
        return {
            current: Number(data?.current_streak ?? 0),
            longest: Number(data?.longest_streak ?? 0),
            lastReadDate: (data?.last_read_date as string) ?? null,
        };
    } catch {
        return { current: 0, longest: 0, lastReadDate: null };
    }
}
