/*
 * Copyright (C) Contributors to the Suwayomi project
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */

import { describe, expect, it } from 'vitest';
import { shouldQueryUpdates, updatesChapterFilter, updatesFeedState } from '@/features/updates/UpdatesFeed.ts';

describe('updatesChapterFilter', () => {
    it('filters on the caller manga ids, never the shared inLibrary flag', () => {
        // inLibrary is global across accounts, so using it leaks other users' series.
        const filter = updatesChapterFilter([7, 9]);

        expect(filter).toEqual({ mangaId: { in: [7, 9] } });
        expect(filter).not.toHaveProperty('inLibrary');
    });

    it('copies the id list so a later library mutation cannot alter a live query', () => {
        const ids = [1];
        const filter = updatesChapterFilter(ids);
        ids.push(2);

        expect(filter.mangaId?.in).toEqual([1]);
    });
});

describe('shouldQueryUpdates', () => {
    it('waits for the library before querying, so the feed never flashes empty', () => {
        expect(shouldQueryUpdates(false, [1, 2])).toBe(false);
    });

    it('skips the round trip for an empty library', () => {
        expect(shouldQueryUpdates(true, [])).toBe(false);
    });

    it('queries once the library has engine series', () => {
        expect(shouldQueryUpdates(true, [1])).toBe(true);
    });
});

describe('updatesFeedState', () => {
    const base = { libraryLoaded: true, mangaIds: [1], isLoading: false, entryCount: 0 };

    it('is loading until the library resolves', () => {
        expect(updatesFeedState({ ...base, libraryLoaded: false })).toBe('loading');
    });

    it('distinguishes an empty library from a library with no new chapters', () => {
        expect(updatesFeedState({ ...base, mangaIds: [] })).toBe('empty-library');
        expect(updatesFeedState(base)).toBe('no-updates');
    });

    it('stays loading while the chapter query is in flight', () => {
        expect(updatesFeedState({ ...base, isLoading: true })).toBe('loading');
    });

    it('is ready as soon as there are entries, even while paging', () => {
        expect(updatesFeedState({ ...base, isLoading: true, entryCount: 3 })).toBe('ready');
    });
});
