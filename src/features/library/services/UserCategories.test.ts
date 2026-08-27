/*
 * Copyright (C) Contributors to the Suwayomi project
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */

import { describe, expect, it } from 'vitest';
import { engineIdsOf, nextPosition, refKeysOf } from '@/features/library/services/UserCategories.ts';

describe('engineIdsOf', () => {
    it('reads the ref columns', () => {
        expect(engineIdsOf([{ category_id: 'c', manga_id: 5, source_kind: 'engine', external_id: '5' }])).toEqual([5]);
    });

    it('falls back to manga_id for rows written before the catalog-ref migration', () => {
        expect(engineIdsOf([{ category_id: 'c', manga_id: 7 }])).toEqual([7]);
    });

    it('drops book memberships, which the engine grid cannot resolve', () => {
        const rows = [
            { category_id: 'c', manga_id: null, source_kind: 'gutenberg', external_id: '1342' },
            { category_id: 'c', manga_id: 9, source_kind: 'engine', external_id: '9' },
        ];

        expect(engineIdsOf(rows)).toEqual([9]);
    });

    it('drops rows with no usable identity rather than emitting NaN', () => {
        expect(engineIdsOf([{ category_id: 'c', manga_id: null }])).toEqual([]);
        expect(engineIdsOf([{ category_id: 'c', source_kind: 'engine', external_id: 'not-a-number' }])).toEqual([]);
    });
});

describe('refKeysOf', () => {
    it('keys every format, so a book can be filed on the same shelf as a manga', () => {
        const keys = refKeysOf([
            { category_id: 'c', manga_id: 9, source_kind: 'engine', external_id: '9' },
            { category_id: 'c', manga_id: null, source_kind: 'gutenberg', external_id: '1342' },
        ]);

        expect([...keys].sort()).toEqual(['engine::9', 'gutenberg::1342']);
    });

    it('deduplicates', () => {
        const keys = refKeysOf([
            { category_id: 'c', source_kind: 'gutenberg', external_id: '1342' },
            { category_id: 'd', source_kind: 'gutenberg', external_id: '1342' },
        ]);

        expect(keys.size).toBe(1);
    });
});

describe('nextPosition', () => {
    it('places a new category after the last one', () => {
        expect(
            nextPosition([
                { id: 'a', name: 'A', position: 0 },
                { id: 'b', name: 'B', position: 1 },
            ]),
        ).toBe(2);
    });

    it('is zero for an empty bar', () => {
        expect(nextPosition([])).toBe(0);
    });

    it('does not collide after a middle category is deleted', () => {
        // Using length would return 1, which already exists.
        expect(
            nextPosition([
                { id: 'a', name: 'A', position: 0 },
                { id: 'c', name: 'C', position: 2 },
            ]),
        ).toBe(3);
    });
});
