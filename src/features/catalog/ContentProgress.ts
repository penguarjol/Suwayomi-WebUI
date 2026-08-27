/*
 * Copyright (C) Contributors to the Suwayomi project
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */

/**
 * Format-agnostic reading progress.
 *
 * A page index cannot describe a position in reflowable text, and an EPUB
 * locator cannot describe a manga page, so a progress record carries both and
 * the reader picks. The pure mapping lives here so it is testable without
 * Supabase; `UserProgress.ts` is the I/O shell.
 *
 * Contract with `set_content_progress` in
 * `supabase/migrations/20260827130000_multi_format_catalog_ref.sql` — the merge
 * rules below mirror that RPC's `on conflict` clause, so the optimistic client
 * value never disagrees with what the database keeps.
 */

import {
    CONTENT_TYPES,
    type CatalogRef,
    type ContentType,
    type SourceKind,
    isTextFormat,
} from '@/features/catalog/CatalogRef.ts';

export interface ProgressRef {
    contentType: ContentType;
    sourceKind: SourceKind;
    workExternalId: string;
    chapterExternalId: string;
    chapterIndex: number | null;
}

export interface ProgressPosition {
    page?: number;
    locator?: string | null;
    isRead: boolean;
}

export interface ProgressState {
    lastPageRead: number;
    isRead: boolean;
    locator?: string | null;
}

export interface ProgressEntry extends ProgressState {
    ref: CatalogRef;
    chapterExternalId: string;
    locator: string | null;
    updatedUnix: number;
}

export const engineProgressRef = (mangaId: number, chapterId: number, chapterIndex?: number): ProgressRef => ({
    contentType: 'manga',
    sourceKind: 'engine',
    workExternalId: String(mangaId),
    chapterExternalId: String(chapterId),
    chapterIndex: chapterIndex ?? null,
});

/**
 * A ref for formats with no chapter division — a single EPUB or audiobook is
 * one continuous unit, so the chapter id is the work id and progress is carried
 * by the locator.
 */
export const wholeWorkProgressRef = (ref: CatalogRef): ProgressRef => ({
    contentType: ref.contentType,
    sourceKind: ref.sourceKind,
    workExternalId: ref.externalId,
    chapterExternalId: ref.externalId,
    chapterIndex: null,
});

const normalizePage = (page: number | undefined): number => {
    if (!Number.isFinite(page)) {
        return 0;
    }
    return Math.max(0, Math.round(page as number));
};

/** Shapes a write for the `set_content_progress` RPC. */
export function toProgressWrite(ref: ProgressRef, position: ProgressPosition) {
    return {
        p_content_type: ref.contentType,
        p_source_kind: ref.sourceKind,
        p_work_external_id: ref.workExternalId,
        p_chapter_external_id: ref.chapterExternalId,
        p_chapter_index: ref.chapterIndex,
        p_last_page_read: normalizePage(position.page),
        p_is_read: position.isRead,
        p_locator: position.locator ?? null,
    };
}

interface ProgressRow {
    content_type?: string | null;
    source_kind?: string | null;
    work_external_id?: string | null;
    chapter_external_id?: string | null;
    manga_id?: number | null;
    chapter_id?: number | null;
    last_page_read?: number | null;
    is_read?: boolean | null;
    locator?: string | null;
    updated_at?: string | null;
}

const unixSeconds = (value: string | null | undefined): number => {
    if (!value) {
        return 0;
    }
    const parsed = Date.parse(value);
    return Number.isFinite(parsed) ? Math.floor(parsed / 1000) : 0;
};

/** Reads a progress row, tolerating rows written before the catalog-ref migration. */
export function progressRowToEntry(row: ProgressRow): ProgressEntry | null {
    const workExternalId = row.work_external_id ?? (row.manga_id != null ? String(row.manga_id) : null);
    const chapterExternalId = row.chapter_external_id ?? (row.chapter_id != null ? String(row.chapter_id) : null);
    if (!workExternalId || !chapterExternalId) {
        return null;
    }

    const contentType = CONTENT_TYPES.includes(row.content_type as ContentType)
        ? (row.content_type as ContentType)
        : 'manga';

    return {
        ref: {
            contentType,
            sourceKind: (row.source_kind as SourceKind) ?? 'engine',
            externalId: workExternalId,
        },
        chapterExternalId,
        lastPageRead: Number(row.last_page_read ?? 0),
        isRead: !!row.is_read,
        locator: row.locator ?? null,
        updatedUnix: unixSeconds(row.updated_at),
    };
}

/** Mirrors the RPC's upsert rules: progress advances and never rewinds. */
export function mergeProgress(existing: ProgressState, incoming: ProgressState): Required<ProgressState> {
    return {
        lastPageRead: Math.max(existing.lastPageRead, incoming.lastPageRead),
        isRead: existing.isRead || incoming.isRead,
        locator: incoming.locator ?? existing.locator ?? null,
    };
}

export type ResumePosition = { kind: 'page'; value: number } | { kind: 'locator'; value: string };

/**
 * Where the reader should open. A finished chapter restarts from the beginning
 * rather than dropping the reader on the last page.
 */
export function resumePosition(contentType: ContentType, state: ProgressState): ResumePosition {
    if (state.isRead) {
        return { kind: 'page', value: 0 };
    }
    if (isTextFormat(contentType) && state.locator) {
        return { kind: 'locator', value: state.locator };
    }
    return { kind: 'page', value: state.lastPageRead };
}
