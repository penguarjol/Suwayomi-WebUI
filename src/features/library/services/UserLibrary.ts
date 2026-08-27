/*
 * Copyright (C) Contributors to the Suwayomi project
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */

import { create } from 'zustand';
import { supabase } from '@/lib/SupabaseClient.ts';
import { requestManager } from '@/lib/requests/RequestManager.ts';
import { defaultPromiseErrorHandler } from '@/lib/DefaultPromiseErrorHandler.ts';
import { clearRefCategories } from '@/features/library/services/UserCategories.ts';
import { CatalogRef, engineRef, refKey, rowToRef } from '@/features/catalog/CatalogRef.ts';

/**
 * Per-user library (multi-tenancy). The Suwayomi engine's `inLibrary` flag is
 * global/shared, so each user's personal favorites live in Supabase
 * (`user_library`) isolated by RLS. The engine still provides the shared
 * source catalog and cover/metadata; ownership is per user (see ADR-0005).
 *
 * Entries are keyed by catalog ref, so engine manga, Originals and books share
 * one library. `favoriteIds`/`favoriteTitles` remain as engine-only views for
 * the manga screens.
 */

let cachedUserId: string | null = null;

const resolveUserId = async (): Promise<string | null> => {
    if (cachedUserId) return cachedUserId;
    const { data } = await supabase.auth.getUser();
    cachedUserId = data.user?.id ?? null;
    return cachedUserId;
};

export interface LibraryEntry {
    ref: CatalogRef;
    title: string | null;
    thumbnailUrl: string | null;
    /** Engine catalog id, present only for `sourceKind === 'engine'`. */
    mangaId: number | null;
}

interface LibraryRow {
    manga_id?: number | null;
    title?: string | null;
    thumbnail_url?: string | null;
    content_type?: string | null;
    source_kind?: string | null;
    external_id?: string | null;
}

/**
 * Read the library, degrading column-by-column. The WebUI and the database
 * deploy on different triggers (tags vs main), so a client can run against a
 * schema that predates the catalog-ref columns. A missing column must never
 * present as an empty library.
 */
async function fetchRows(): Promise<LibraryRow[]> {
    const selects = [
        'manga_id, title, thumbnail_url, content_type, source_kind, external_id',
        'manga_id, title',
        'manga_id',
    ];

    let lastError: unknown;
    for (const select of selects) {
        // eslint-disable-next-line no-await-in-loop -- fallbacks are ordered; only run the next one if this fails.
        const { data, error } = await supabase.from('user_library').select(select);
        if (!error) {
            return (data ?? []) as unknown as LibraryRow[];
        }
        lastError = error;
    }
    throw lastError;
}

const toEntry = (row: LibraryRow): LibraryEntry | null => {
    const ref = rowToRef(row);
    if (!ref) return null;
    return {
        ref,
        title: row.title ?? null,
        thumbnailUrl: row.thumbnail_url ?? null,
        mangaId: ref.sourceKind === 'engine' ? Number(ref.externalId) : null,
    };
};

interface UserLibraryStore {
    entries: LibraryEntry[];
    /** Engine manga ids only — the manga screens' view of the library. */
    favoriteIds: number[];
    favoriteTitles: Record<number, string | null>;
    loaded: boolean;
    load: () => Promise<void>;
    add: (mangaId: number, title?: string | null) => Promise<void>;
    remove: (mangaId: number) => Promise<void>;
    addRef: (ref: CatalogRef, meta?: { title?: string | null; thumbnailUrl?: string | null }) => Promise<void>;
    removeRef: (ref: CatalogRef) => Promise<void>;
    hasRef: (ref: CatalogRef) => boolean;
    reset: () => void;
}

const engineView = (entries: LibraryEntry[]) => {
    const engineEntries = entries.filter((entry) => entry.mangaId != null);
    return {
        favoriteIds: engineEntries.map((entry) => entry.mangaId as number),
        favoriteTitles: Object.fromEntries(engineEntries.map((entry) => [entry.mangaId as number, entry.title])),
    };
};

export const useUserLibraryStore = create<UserLibraryStore>((set, get) => ({
    entries: [],
    favoriteIds: [],
    favoriteTitles: {},
    loaded: false,
    load: async () => {
        try {
            const userId = await resolveUserId();
            if (!userId) {
                set({ loaded: true });
                return;
            }

            const entries = (await fetchRows()).map(toEntry).filter((entry): entry is LibraryEntry => entry !== null);
            set({ entries, ...engineView(entries), loaded: true });
        } catch (e) {
            // Keep the UI usable, but surface the failure instead of hiding it.
            defaultPromiseErrorHandler('UserLibrary::load')(e);
            set({ loaded: true });
        }
    },
    addRef: async (ref, meta) => {
        const previous = get().entries;
        if (previous.some((entry) => refKey(entry.ref) === refKey(ref))) return;

        const entry: LibraryEntry = {
            ref,
            title: meta?.title ?? null,
            thumbnailUrl: meta?.thumbnailUrl ?? null,
            mangaId: ref.sourceKind === 'engine' ? Number(ref.externalId) : null,
        };
        const optimistic = [...previous, entry];
        set({ entries: optimistic, ...engineView(optimistic) });

        const rollback = () => set({ entries: previous, ...engineView(previous) });

        const userId = await resolveUserId();
        if (!userId) {
            rollback();
            throw new Error('Not authenticated');
        }

        const full = {
            user_id: userId,
            manga_id: entry.mangaId,
            content_type: ref.contentType,
            source_kind: ref.sourceKind,
            external_id: ref.externalId,
            title: entry.title,
        };

        let { error } = await supabase
            .from('user_library')
            .upsert(full, { onConflict: 'user_id,source_kind,external_id' });
        if (error && entry.mangaId != null) {
            // Pre-catalog-ref schema: fall back to the engine-only shape so a
            // manga favorite is never lost just because the columns are missing.
            ({ error } = await supabase
                .from('user_library')
                .upsert(
                    { user_id: userId, manga_id: entry.mangaId, title: entry.title },
                    { onConflict: 'user_id,manga_id' },
                ));
        }
        if (error) {
            rollback();
            throw error;
        }

        // Engine "track" union flag: set the shared inLibrary so the engine keeps
        // fetching new chapters for any series at least one user favorites
        // (ADR-0005). Fire-and-forget; Supabase is the per-user source of truth.
        if (entry.mangaId != null) {
            requestManager
                .updateManga(entry.mangaId, { updateManga: { inLibrary: true } })
                .response.catch(defaultPromiseErrorHandler('UserLibrary::trackInEngine'));
        }
    },
    removeRef: async (ref) => {
        const previous = get().entries;
        const next = previous.filter((entry) => refKey(entry.ref) !== refKey(ref));
        set({ entries: next, ...engineView(next) });

        const rollback = () => set({ entries: previous, ...engineView(previous) });

        const userId = await resolveUserId();
        if (!userId) {
            rollback();
            throw new Error('Not authenticated');
        }

        let { error } = await supabase
            .from('user_library')
            .delete()
            .eq('user_id', userId)
            .eq('source_kind', ref.sourceKind)
            .eq('external_id', ref.externalId);
        if (error && ref.sourceKind === 'engine') {
            ({ error } = await supabase
                .from('user_library')
                .delete()
                .eq('user_id', userId)
                .eq('manga_id', Number(ref.externalId)));
        }
        if (error) {
            rollback();
            throw error;
        }

        // Category membership has no foreign key into user_library, so it has to
        // be dropped explicitly or a later re-add inherits the old shelves.
        clearRefCategories(ref).catch(defaultPromiseErrorHandler('UserLibrary::clearCategories'));
    },
    add: (mangaId, title) => get().addRef(engineRef(mangaId), { title }),
    remove: (mangaId) => get().removeRef(engineRef(mangaId)),
    hasRef: (ref) => get().entries.some((entry) => refKey(entry.ref) === refKey(ref)),
    reset: () => {
        cachedUserId = null;
        set({ entries: [], favoriteIds: [], favoriteTitles: {}, loaded: false });
    },
}));
