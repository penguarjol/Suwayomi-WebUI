/*
 * Copyright (C) Contributors to the Suwayomi project
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */

import { describe, expect, it } from 'vitest';
import {
    bookEntryPath,
    bookPopularPath,
    bookEntryToRef,
    bookFilePath,
    bookSearchPath,
    groupBySource,
    linkOutLabel,
    partitionByReadability,
    type BookEntry,
} from '@/features/books/Books.ts';

const entry = (overrides: Partial<BookEntry> = {}): BookEntry => ({
    contentType: 'book',
    sourceKind: 'gutenberg',
    externalId: '1342',
    title: 'Pride and Prejudice',
    authors: ['Jane Austen'],
    coverUrl: null,
    description: null,
    language: 'en',
    publishedYear: 1813,
    runtimeSeconds: null,
    readGate: { allowed: true, reason: 'public_domain' },
    links: { info: null, download: null },
    ...overrides,
});

describe('bookSearchPath', () => {
    it('encodes the query', () => {
        expect(bookSearchPath({ query: 'a court of thorns' })).toBe('/api/books/search?q=a+court+of+thorns');
    });

    it('includes the page only when past the first', () => {
        expect(bookSearchPath({ query: 'x' })).not.toContain('page=');
        expect(bookSearchPath({ query: 'x', page: 3 })).toContain('page=3');
    });

    it('scopes to selected sources', () => {
        expect(bookSearchPath({ query: 'x', sourceKinds: ['gutenberg', 'librivox'] })).toContain(
            'source=gutenberg%2Clibrivox',
        );
    });

    it('omits the source parameter when nothing is selected', () => {
        expect(bookSearchPath({ query: 'x', sourceKinds: [] })).not.toContain('source=');
    });
});

describe('bookEntryPath', () => {
    it('passes the id as a query parameter so a slash survives', () => {
        expect(bookEntryPath('standardebooks', 'jane-austen/persuasion')).toBe(
            '/api/books/entry/standardebooks?id=jane-austen%2Fpersuasion',
        );
    });
});

describe('bookFilePath', () => {
    it('puts the id in the query, since Standard Ebooks ids contain a slash', () => {
        expect(bookFilePath(entry({ sourceKind: 'standardebooks', externalId: 'jane-austen/persuasion' }))).toBe(
            '/api/books/file/standardebooks?id=jane-austen%2Fpersuasion',
        );
    });

    it('returns null for an entry the gate does not allow', () => {
        expect(bookFilePath(entry({ readGate: { allowed: false, reason: 'not_public_access' } }))).toBeNull();
    });
});

describe('bookEntryToRef', () => {
    it('maps an entry onto the catalog ref used by library and progress', () => {
        expect(bookEntryToRef(entry())).toEqual({
            contentType: 'book',
            sourceKind: 'gutenberg',
            externalId: '1342',
        });
    });

    it('keeps the audiobook content type distinct', () => {
        expect(bookEntryToRef(entry({ contentType: 'audiobook', sourceKind: 'librivox' })).contentType).toBe(
            'audiobook',
        );
    });
});

describe('partitionByReadability', () => {
    it('separates readable entries from link-out-only ones', () => {
        const readable = entry();
        const gated = entry({ externalId: 'OL1W', readGate: { allowed: false, reason: 'not_public_access' } });

        expect(partitionByReadability([gated, readable])).toEqual({ readable: [readable], linkOut: [gated] });
    });

    it('handles an empty list', () => {
        expect(partitionByReadability([])).toEqual({ readable: [], linkOut: [] });
    });
});

describe('groupBySource', () => {
    it('groups entries by source, preserving order within a group', () => {
        const a = entry({ externalId: '1' });
        const b = entry({ externalId: '2' });
        const c = entry({ sourceKind: 'librivox', externalId: '3' });

        expect(groupBySource([a, c, b])).toEqual([
            { sourceKind: 'gutenberg', entries: [a, b] },
            { sourceKind: 'librivox', entries: [c] },
        ]);
    });

    it('never mixes formats inside one group — that is the anti-spam guarantee', () => {
        const groups = groupBySource([entry(), entry({ contentType: 'audiobook', sourceKind: 'librivox' })]);
        for (const group of groups) {
            const types = new Set(group.entries.map((e) => e.contentType));
            expect(types.size).toBe(1);
        }
    });
});

describe('linkOutLabel', () => {
    it('explains a borrow-only title without implying we can serve it', () => {
        expect(linkOutLabel('not_public_access')).toMatch(/library|retailer|borrow/i);
    });

    it('has a label for every reason the gate can return', () => {
        for (const reason of ['not_public_access', 'unknown_access', 'forbidden_source']) {
            expect(linkOutLabel(reason).length).toBeGreaterThan(0);
        }
    });

    it('falls back to a neutral label for an unrecognized reason', () => {
        expect(linkOutLabel('something_new').length).toBeGreaterThan(0);
    });

    it('never claims the title is readable', () => {
        for (const reason of ['not_public_access', 'unknown_access', 'forbidden_source', 'weird']) {
            expect(linkOutLabel(reason)).not.toMatch(/read now/i);
        }
    });
});

describe('bookPopularPath', () => {
    it('needs no parameters for the default shelf', () => {
        expect(bookPopularPath()).toBe('/api/books/popular');
    });

    it('scopes the shelf to specific sources', () => {
        expect(bookPopularPath({ sourceKinds: ['gutenberg', 'librivox'] })).toBe(
            '/api/books/popular?source=gutenberg%2Clibrivox',
        );
    });

    it('omits page one, since it is the default', () => {
        expect(bookPopularPath({ page: 1 })).toBe('/api/books/popular');
        expect(bookPopularPath({ page: 3 })).toBe('/api/books/popular?page=3');
    });
});
