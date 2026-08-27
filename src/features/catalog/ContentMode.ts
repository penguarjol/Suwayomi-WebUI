/*
 * Copyright (C) Contributors to the Suwayomi project
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */

/**
 * The persisted content mode: which formats the user wants to see.
 *
 * Stored on `profiles.content_mode` rather than localStorage so it follows the
 * user to a new device and a shared browser cannot overwrite another account's
 * choice. localStorage is a per-user cache only, to avoid a first-paint flash of
 * "Everything" before the profile loads.
 *
 * Contract with `supabase/migrations/20260827140000_profile_write_scope_and_content_mode.sql`
 * — the values below must match that check constraint. `content_mode` is one of
 * only two columns `authenticated` may write on `profiles`.
 */

import { create } from 'zustand';
import { supabase } from '@/lib/SupabaseClient.ts';
import type { ContentMode } from '@/features/catalog/CatalogRef.ts';

export const CONTENT_MODES = ['all', 'manga', 'books', 'novels'] as const;

/** What a rail declares about itself. `any` means the rail is format-neutral. */
export type RailFormat = ContentMode | 'any';

const LABELS: Record<ContentMode, string> = {
    all: 'Everything',
    manga: 'Manga',
    books: 'Books',
    novels: 'Novels',
};

export const modeLabel = (mode: ContentMode): string => LABELS[mode];

export const normalizeMode = (value: unknown): ContentMode =>
    CONTENT_MODES.includes(value as ContentMode) ? (value as ContentMode) : 'all';

/** The profile is authoritative; the cache only covers the load window. */
export function resolveMode({ profile, cached }: { profile?: string | null; cached?: string | null }): ContentMode {
    if (profile != null) {
        return normalizeMode(profile);
    }
    return normalizeMode(cached);
}

/**
 * Onboarding maps interests onto a mode. Several interests mean "Everything"
 * rather than an arbitrary winner.
 */
export function modeForInterests(interests: readonly ContentMode[]): ContentMode {
    const distinct = [...new Set(interests.filter((interest) => interest !== 'all'))];
    return distinct.length === 1 ? distinct[0] : 'all';
}

/** Whether a rail belongs in the current mode. */
export const railFitsMode = (rail: RailFormat, mode: ContentMode): boolean =>
    mode === 'all' || rail === 'any' || rail === mode;

/**
 * Routes where the mode is a meaningful lens. Everywhere else (a manga detail
 * page, settings, the reader) the control would be inert, and an inert control
 * teaches users the switcher does nothing.
 */
const MODE_SCOPED_ROUTES = ['/home', '/library', '/browse', '/books', '/search'];

export const modeAppliesTo = (pathname: string): boolean =>
    MODE_SCOPED_ROUTES.some((route) => pathname === route || pathname.startsWith(`${route}/`));

const cacheKey = (userId: string) => `nexus.contentMode.${userId}`;

const readCache = (userId: string): string | null => {
    try {
        return localStorage.getItem(cacheKey(userId));
    } catch {
        return null;
    }
};

const writeCache = (userId: string, mode: ContentMode) => {
    try {
        localStorage.setItem(cacheKey(userId), mode);
    } catch {
        // Private-mode storage denial only costs the first-paint optimisation.
    }
};

interface ContentModeStore {
    mode: ContentMode;
    loaded: boolean;
    /** Reads the profile value; falls back to the per-user cache. */
    load: () => Promise<void>;
    /** Optimistic local switch, then persist. */
    setMode: (mode: ContentMode) => Promise<void>;
}

export const useContentMode = create<ContentModeStore>((set) => ({
    mode: 'all',
    loaded: false,

    load: async () => {
        try {
            const userId = (await supabase.auth.getUser()).data.user?.id;
            if (!userId) {
                set({ mode: 'all', loaded: true });
                return;
            }

            const cached = readCache(userId);
            if (cached) {
                set({ mode: normalizeMode(cached) });
            }

            const { data } = await supabase.from('profiles').select('content_mode').eq('id', userId).maybeSingle();
            const mode = resolveMode({ profile: (data?.content_mode as string) ?? null, cached });
            writeCache(userId, mode);
            set({ mode, loaded: true });
        } catch {
            // A profile read failure must not block the app; "Everything" is the
            // safe default because it hides nothing.
            set({ loaded: true });
        }
    },

    setMode: async (mode) => {
        const next = normalizeMode(mode);
        set({ mode: next });

        try {
            const userId = (await supabase.auth.getUser()).data.user?.id;
            if (!userId) return;
            writeCache(userId, next);
            await supabase.from('profiles').update({ content_mode: next }).eq('id', userId);
        } catch {
            // The local switch stands; the next load reconciles from the profile.
        }
    },
}));
