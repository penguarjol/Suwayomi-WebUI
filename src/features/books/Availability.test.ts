/*
 * Copyright (C) Contributors to the Suwayomi project
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */

import { describe, expect, it } from 'vitest';
import { availabilityOptions, availabilityQuery, withLibbyLink } from '@/features/books/Availability.ts';
import type { BookEntry } from '@/features/books/Books.ts';

const entry = (overrides: Partial<BookEntry> = {}): BookEntry => ({
    contentType: 'book',
    sourceKind: 'openlibrary',
    externalId: 'OL17352669W',
    title: 'A Court of Thorns and Roses',
    authors: ['Sarah J. Maas'],
    coverUrl: null,
    description: null,
    language: 'eng',
    publishedYear: 2015,
    runtimeSeconds: null,
    readGate: { allowed: false, reason: 'not_public_access' },
    links: { info: 'https://openlibrary.org/works/OL17352669W', download: null },
    ...overrides,
});

describe('availabilityQuery', () => {
    it('combines the title with the primary author', () => {
        expect(availabilityQuery(entry())).toBe('A Court of Thorns and Roses Sarah J. Maas');
    });

    it('uses only the first author, since more names narrow a catalog search too far', () => {
        expect(availabilityQuery(entry({ authors: ['Neil Gaiman', 'Terry Pratchett'] }))).toBe(
            'A Court of Thorns and Roses Neil Gaiman',
        );
    });

    it('falls back to the title alone when the source gave no author', () => {
        expect(availabilityQuery(entry({ authors: [] }))).toBe('A Court of Thorns and Roses');
    });

    it('ignores blank author entries', () => {
        expect(availabilityQuery(entry({ authors: ['   ', 'Sarah J. Maas'] }))).toBe(
            'A Court of Thorns and Roses Sarah J. Maas',
        );
    });
});

describe('availabilityOptions', () => {
    it('offers nothing for a book we can open in the reader', () => {
        // Upselling a retailer on a title already being served is noise.
        const options = availabilityOptions(entry({ readGate: { allowed: true, reason: 'public_domain' } }));
        expect(options).toEqual([]);
    });

    it('leads with borrowing, because it is the free and licensed route', () => {
        const [first, second] = availabilityOptions(entry());
        expect(first.kind).toBe('borrow');
        expect(second.kind).toBe('borrow');
    });

    it('orders borrow before buy before info', () => {
        const kinds = availabilityOptions(entry()).map((option) => option.kind);
        const rank = { borrow: 0, buy: 1, info: 2 };
        expect(kinds).toEqual([...kinds].sort((a, b) => rank[a] - rank[b]));
    });

    it('sends every destination the title and author', () => {
        const options = availabilityOptions(entry());
        expect(options.length).toBeGreaterThan(2);

        for (const option of options.filter((o) => o.kind !== 'info')) {
            const decoded = decodeURIComponent(option.url.replace(/\+/g, ' '));
            expect(decoded).toContain('A Court of Thorns and Roses');
            expect(decoded).toContain('Sarah J. Maas');
        }
    });

    it('escapes a title that would otherwise break the query string', () => {
        const options = availabilityOptions(entry({ title: 'Cats & Dogs: A "Study"', authors: [] }));
        const [borrow] = options;

        expect(borrow.url).not.toContain(' ');
        expect(borrow.url).not.toContain('"');
        // The ampersand must be escaped, or everything after it is read as a
        // second query parameter and the search silently truncates.
        expect(borrow.url).toContain('%26');
        expect(decodeURIComponent(borrow.url.replace(/\+/g, ' '))).toContain('Cats & Dogs: A "Study"');
    });

    it('only links out over https, since these open in a new tab', () => {
        for (const option of availabilityOptions(entry())) {
            expect(option.url.startsWith('https://')).toBe(true);
        }
    });

    it('includes the source page only when the source gave us one', () => {
        const withInfo = availabilityOptions(entry());
        expect(withInfo.some((option) => option.kind === 'info')).toBe(true);

        const withoutInfo = availabilityOptions(entry({ links: { info: null, download: null } }));
        expect(withoutInfo.some((option) => option.kind === 'info')).toBe(false);
        expect(withoutInfo.length).toBeGreaterThan(0);
    });

    it('never exposes an internal or download url', () => {
        const options = availabilityOptions(
            entry({ links: { info: 'https://openlibrary.org/works/OL1W', download: 'https://cdn.example/book.epub' } }),
        );
        expect(options.every((option) => !option.url.includes('/api/'))).toBe(true);
        expect(options.every((option) => !option.url.includes('book.epub'))).toBe(true);
    });

    it('gives every option a stable id so the list can be keyed', () => {
        const ids = availabilityOptions(entry()).map((option) => option.id);
        expect(new Set(ids).size).toBe(ids.length);
    });

    it('describes an audiobook in terms of listening, not reading', () => {
        const options = availabilityOptions(entry({ contentType: 'audiobook' }));
        const borrow = options.find((option) => option.kind === 'borrow');

        expect(borrow?.detail.toLowerCase()).toContain('audiobook');
    });
});

describe('withLibbyLink', () => {
    const share = 'https://link.overdrive.com/share?q=l_EPANhexNI';

    it('leaves the options untouched when OverDrive returned nothing', () => {
        // The unconfigured and title-not-carried cases both land here, and both
        // must keep the plain catalog search that already works.
        const options = availabilityOptions(entry());
        expect(withLibbyLink(options, null)).toEqual(options);
    });

    it('swaps the generic search for the title-specific share link', () => {
        const merged = withLibbyLink(availabilityOptions(entry()), share);
        const libby = merged.find((option) => option.id === 'libby');

        expect(libby?.url).toBe(share);
        expect(libby?.detail).toMatch(/near you/i);
    });

    it('keeps the borrow-first ordering', () => {
        const merged = withLibbyLink(availabilityOptions(entry()), share);
        expect(merged[0].id).toBe('libby');
        expect(merged.map((option) => option.id)).toEqual(availabilityOptions(entry()).map((option) => option.id));
    });

    it('changes nothing else', () => {
        const before = availabilityOptions(entry());
        const after = withLibbyLink(before, share);

        for (const option of after.filter((o) => o.id !== 'libby')) {
            expect(option).toEqual(before.find((b) => b.id === option.id));
        }
    });

    it('does not invent an option for a book we can already read', () => {
        const readable = availabilityOptions(entry({ readGate: { allowed: true, reason: 'public_domain' } }));
        expect(withLibbyLink(readable, share)).toEqual([]);
    });
});
