/*
 * Copyright (C) Contributors to the Suwayomi project
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */

import { ChapterFilterInput } from '@/lib/graphql/generated/graphql.ts';

/**
 * The engine is single-user, so its `inLibrary` flag is the union of every
 * account's favorites (see ADR-0005): filtering on it shows each user every
 * other user's series. The per-user feed filters on the caller's own manga ids
 * instead, which come from `user_library` under RLS.
 */
export const updatesChapterFilter = (mangaIds: readonly number[]): ChapterFilterInput => ({
    mangaId: { in: [...mangaIds] },
});

/**
 * An empty id list is a real answer ("your library is empty"), not a missing
 * one — but asking the engine for `mangaId in []` is a wasted round trip whose
 * answer we already know.
 */
export const shouldQueryUpdates = (libraryLoaded: boolean, mangaIds: readonly number[]): boolean =>
    libraryLoaded && mangaIds.length > 0;

export type UpdatesFeedState = 'loading' | 'empty-library' | 'no-updates' | 'ready';

export const updatesFeedState = ({
    libraryLoaded,
    mangaIds,
    isLoading,
    entryCount,
}: {
    libraryLoaded: boolean;
    mangaIds: readonly number[];
    isLoading: boolean;
    entryCount: number;
}): UpdatesFeedState => {
    if (!libraryLoaded) return 'loading';
    if (mangaIds.length === 0) return 'empty-library';
    if (entryCount > 0) return 'ready';
    return isLoading ? 'loading' : 'no-updates';
};
