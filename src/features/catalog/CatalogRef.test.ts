/*
 * Copyright (C) Contributors to the Suwayomi project
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */

import { describe, expect, it } from 'vitest';
import {
    CONTENT_TYPES,
    SOURCE_KINDS,
    engineRef,
    isTextFormat,
    matchesMode,
    parseRefKey,
    refKey,
    rowToRef,
} from '@/features/catalog/CatalogRef.ts';

describe('engineRef', () => {
    it('builds a manga ref from an engine id', () => {
        expect(engineRef(42)).toEqual({ contentType: 'manga', sourceKind: 'engine', externalId: '42' });
    });

    it('stringifies the id, because external ids are text in the database', () => {
        expect(engineRef(42).externalId).toBe('42');
    });
});

describe('refKey / parseRefKey', () => {
    it('round-trips a ref', () => {
        const ref = { contentType: 'book', sourceKind: 'gutenberg', externalId: '1342' } as const;
        expect(parseRefKey(refKey(ref))).toEqual({ sourceKind: 'gutenberg', externalId: '1342' });
    });

    it('keys on source and id only, since content type is not part of identity', () => {
        const asBook = { contentType: 'book', sourceKind: 'gutenberg', externalId: '1342' } as const;
        const asNovel = { contentType: 'novel', sourceKind: 'gutenberg', externalId: '1342' } as const;
        expect(refKey(asBook)).toBe(refKey(asNovel));
    });

    it('distinguishes the same id in different catalogs', () => {
        const gutenberg = { contentType: 'book', sourceKind: 'gutenberg', externalId: '1342' } as const;
        const opds = { contentType: 'book', sourceKind: 'opds', externalId: '1342' } as const;
        expect(refKey(gutenberg)).not.toBe(refKey(opds));
    });

    it('survives an external id containing the separator', () => {
        const ref = { contentType: 'book', sourceKind: 'opds', externalId: 'shelf:1/vol:2' } as const;
        expect(parseRefKey(refKey(ref))).toEqual({ sourceKind: 'opds', externalId: 'shelf:1/vol:2' });
    });

    it('returns null for a malformed key rather than a half-built ref', () => {
        expect(parseRefKey('gutenberg')).toBeNull();
    });
});

describe('rowToRef', () => {
    it('reads the ref columns when present', () => {
        expect(rowToRef({ content_type: 'book', source_kind: 'gutenberg', external_id: '1342' })).toEqual({
            contentType: 'book',
            sourceKind: 'gutenberg',
            externalId: '1342',
        });
    });

    // Rows written before the migration, or by a client that only knows manga.
    it('falls back to manga_id so pre-migration rows still resolve', () => {
        expect(rowToRef({ manga_id: 7 })).toEqual({
            contentType: 'manga',
            sourceKind: 'engine',
            externalId: '7',
        });
    });

    it('returns null when there is no usable identity at all', () => {
        expect(rowToRef({})).toBeNull();
    });

    it('prefers the explicit ref over manga_id when both are present', () => {
        expect(rowToRef({ manga_id: 7, source_kind: 'gutenberg', external_id: '1342' })?.externalId).toBe('1342');
    });

    it('defaults an unknown content type to manga rather than dropping the row', () => {
        expect(rowToRef({ source_kind: 'engine', external_id: '7', content_type: 'nonsense' })?.contentType).toBe(
            'manga',
        );
    });
});

describe('matchesMode', () => {
    const manga = { contentType: 'manga', sourceKind: 'engine', externalId: '1' } as const;
    const book = { contentType: 'book', sourceKind: 'gutenberg', externalId: '2' } as const;
    const novel = { contentType: 'novel', sourceKind: 'opds', externalId: '3' } as const;
    const audiobook = { contentType: 'audiobook', sourceKind: 'librivox', externalId: '4' } as const;

    it('"all" matches everything', () => {
        expect([manga, book, novel, audiobook].every((r) => matchesMode(r, 'all'))).toBe(true);
    });

    it('manga mode includes comics but not books', () => {
        expect(matchesMode(manga, 'manga')).toBe(true);
        expect(matchesMode(book, 'manga')).toBe(false);
    });

    it('books mode includes audiobooks, which are a book format not a novel format', () => {
        expect(matchesMode(book, 'books')).toBe(true);
        expect(matchesMode(audiobook, 'books')).toBe(true);
        expect(matchesMode(novel, 'books')).toBe(false);
    });

    it('novels mode matches novels only', () => {
        expect(matchesMode(novel, 'novels')).toBe(true);
        expect(matchesMode(manga, 'novels')).toBe(false);
        expect(matchesMode(book, 'novels')).toBe(false);
    });

    it('every content type is reachable from some mode, so nothing is unfilterable', () => {
        const modes = ['manga', 'books', 'novels'] as const;
        CONTENT_TYPES.filter((type) => type !== 'other').forEach((contentType) => {
            const ref = { contentType, sourceKind: 'engine', externalId: 'x' } as const;
            expect(modes.some((mode) => matchesMode(ref, mode))).toBe(true);
        });
    });
});

describe('isTextFormat', () => {
    it('routes books and novels to the text reader', () => {
        expect(isTextFormat('book')).toBe(true);
        expect(isTextFormat('novel')).toBe(true);
    });

    it('keeps manga and comics on the image reader', () => {
        expect(isTextFormat('manga')).toBe(false);
        expect(isTextFormat('comic')).toBe(false);
    });

    // Audio is neither; it needs a player, and treating it as text would render
    // an empty page instead of failing visibly.
    it('does not claim audiobooks', () => {
        expect(isTextFormat('audiobook')).toBe(false);
    });
});

describe('vocabulary', () => {
    // These lists mirror is_valid_content_type / is_valid_source_kind in
    // 20260827130000_multi_format_catalog_ref.sql. A value the DB rejects would
    // fail as a check violation at write time.
    it('matches the content types the database accepts', () => {
        expect([...CONTENT_TYPES]).toEqual(['manga', 'comic', 'novel', 'book', 'audiobook', 'other']);
    });

    it('matches the source kinds the database accepts', () => {
        expect([...SOURCE_KINDS]).toEqual([
            'engine',
            'original',
            'openlibrary',
            'gutenberg',
            'standardebooks',
            'librivox',
            'opds',
        ]);
    });
});
