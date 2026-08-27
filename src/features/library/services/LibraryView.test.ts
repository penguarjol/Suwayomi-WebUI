/*
 * Copyright (C) Contributors to the Suwayomi project
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */

import { describe, expect, it } from 'vitest';
import { partitionLibraryByMode } from '@/features/library/services/LibraryView.ts';
import type { LibraryEntry } from '@/features/library/services/UserLibrary.ts';
import type { ContentType, SourceKind } from '@/features/catalog/CatalogRef.ts';

const entry = (sourceKind: SourceKind, externalId: string, contentType: ContentType): LibraryEntry => ({
    ref: { contentType, sourceKind, externalId },
    title: `${sourceKind}:${externalId}`,
    thumbnailUrl: null,
    mangaId: sourceKind === 'engine' ? Number(externalId) : null,
});

const manga = entry('engine', '7', 'manga');
const book = entry('gutenberg', '1342', 'book');
const audiobook = entry('librivox', '47', 'audiobook');
const original = entry('original', 'uuid-1', 'novel');

const all = [manga, book, audiobook, original];

describe('partitionLibraryByMode', () => {
    it('keeps everything in all mode', () => {
        const { engineIds, others } = partitionLibraryByMode(all, 'all');
        expect(engineIds).toEqual([7]);
        expect(others).toHaveLength(3);
    });

    it('shows only engine manga in manga mode', () => {
        const { engineIds, others } = partitionLibraryByMode(all, 'manga');
        expect(engineIds).toEqual([7]);
        expect(others).toEqual([]);
    });

    it('shows books and audiobooks in books mode, and no manga', () => {
        const { engineIds, others } = partitionLibraryByMode(all, 'books');
        expect(engineIds).toEqual([]);
        expect(others.map((item) => item.ref.externalId)).toEqual(['1342', '47']);
    });

    it('shows novels in novels mode', () => {
        const { engineIds, others } = partitionLibraryByMode(all, 'novels');
        expect(engineIds).toEqual([]);
        expect(others.map((item) => item.ref.externalId)).toEqual(['uuid-1']);
    });

    it('treats an Original as its own content type, not as an Original bucket', () => {
        // A creator's manga Original belongs in manga mode, not in novels.
        const mangaOriginal = entry('original', 'uuid-2', 'manga');
        const { others } = partitionLibraryByMode([mangaOriginal], 'manga');
        expect(others.map((item) => item.ref.externalId)).toEqual(['uuid-2']);
    });

    it('reports an empty library as empty in every mode', () => {
        const { engineIds, others } = partitionLibraryByMode([], 'all');
        expect(engineIds).toEqual([]);
        expect(others).toEqual([]);
    });

    it('preserves insertion order, which the caller reverses for recency', () => {
        const { others } = partitionLibraryByMode([audiobook, book], 'books');
        expect(others.map((item) => item.ref.externalId)).toEqual(['47', '1342']);
    });
});
