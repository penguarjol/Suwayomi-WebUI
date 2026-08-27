/*
 * Copyright (C) Contributors to the Suwayomi project
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */

import { describe, expect, it } from 'vitest';
import { detailRouteFor, readerKindFor, readerRouteFor } from '@/features/catalog/ReaderRoute.ts';
import type { CatalogRef } from '@/features/catalog/CatalogRef.ts';

const ref = (overrides: Partial<CatalogRef>): CatalogRef => ({
    contentType: 'manga',
    sourceKind: 'engine',
    externalId: '7',
    ...overrides,
});

describe('readerKindFor', () => {
    it('sends reflowable formats to the text reader', () => {
        expect(readerKindFor(ref({ contentType: 'book', sourceKind: 'gutenberg' }))).toBe('text');
        expect(readerKindFor(ref({ contentType: 'novel', sourceKind: 'original' }))).toBe('text');
    });

    it('sends page-image formats to the image reader', () => {
        expect(readerKindFor(ref({ contentType: 'manga' }))).toBe('image');
        expect(readerKindFor(ref({ contentType: 'comic', sourceKind: 'original' }))).toBe('image');
    });

    it('sends audio to neither reader', () => {
        // There is no audio player yet; the detail page link-out is the honest
        // answer rather than opening a reader that cannot play it.
        expect(readerKindFor(ref({ contentType: 'audiobook', sourceKind: 'librivox' }))).toBe('unsupported');
    });
});

describe('readerRouteFor', () => {
    it('routes an engine chapter to the manga reader', () => {
        expect(readerRouteFor(ref({}), { chapterSourceOrder: 3 })).toBe('/manga/7/chapter/3');
    });

    it('returns null for an engine manga with no chapter chosen', () => {
        // Without a chapter there is nothing to open; the caller must send the
        // user to the detail page instead.
        expect(readerRouteFor(ref({}), {})).toBeNull();
    });

    it('routes a book to the text reader with the id as a query parameter', () => {
        expect(readerRouteFor(ref({ contentType: 'book', sourceKind: 'gutenberg', externalId: '1342' }), {})).toBe(
            '/books/read/gutenberg?id=1342',
        );
    });

    it('keeps a slash in a Standard Ebooks id intact', () => {
        expect(
            readerRouteFor(
                ref({ contentType: 'book', sourceKind: 'standardebooks', externalId: 'jane-austen/persuasion' }),
                {},
            ),
        ).toBe('/books/read/standardebooks?id=jane-austen%2Fpersuasion');
    });

    it('routes an Original chapter to the Originals reader', () => {
        expect(
            readerRouteFor(ref({ contentType: 'comic', sourceKind: 'original', externalId: 'work-1' }), {
                chapterId: 'chapter-9',
            }),
        ).toBe('/originals/read/chapter-9');
    });

    it('returns null for an audiobook', () => {
        expect(
            readerRouteFor(ref({ contentType: 'audiobook', sourceKind: 'librivox', externalId: '52' }), {}),
        ).toBeNull();
    });
});

describe('detailRouteFor', () => {
    it('routes engine manga to the manga page', () => {
        expect(detailRouteFor(ref({}))).toBe('/manga/7');
    });

    it('routes an Original to its work page', () => {
        expect(detailRouteFor(ref({ contentType: 'comic', sourceKind: 'original', externalId: 'work-1' }))).toBe(
            '/originals/work/work-1',
        );
    });

    it('routes every book source to the book detail page', () => {
        expect(detailRouteFor(ref({ contentType: 'book', sourceKind: 'openlibrary', externalId: 'OL1W' }))).toBe(
            '/books/detail/openlibrary?id=OL1W',
        );
        expect(detailRouteFor(ref({ contentType: 'audiobook', sourceKind: 'librivox', externalId: '52' }))).toBe(
            '/books/detail/librivox?id=52',
        );
    });
});
