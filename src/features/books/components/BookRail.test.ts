/*
 * Copyright (C) Contributors to the Suwayomi project
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */

import { describe, expect, it } from 'vitest';
import { bookMeta } from '@/features/books/components/BookRail.tsx';
import type { BookEntry } from '@/features/books/Books.ts';

const entry = (overrides: Partial<BookEntry>): BookEntry => ({
    contentType: 'book',
    sourceKind: 'gutenberg',
    externalId: '1342',
    title: 'Pride and Prejudice',
    authors: ['Jane Austen'],
    coverUrl: null,
    description: null,
    language: 'en',
    publishedYear: null,
    runtimeSeconds: null,
    readGate: { allowed: true, reason: 'public_domain' },
    links: { info: null, download: null },
    ...overrides,
});

describe('bookMeta', () => {
    it('shows the author for a readable book', () => {
        expect(bookMeta(entry({}))).toBe('Jane Austen');
    });

    it('shows the runtime for an audiobook', () => {
        expect(bookMeta(entry({ contentType: 'audiobook', runtimeSeconds: 3600 * 12 }))).toBe('12h listen');
        expect(bookMeta(entry({ contentType: 'audiobook', runtimeSeconds: 900 }))).toBe('Under an hour');
    });

    it('never implies a gated title can be read here', () => {
        const gated = entry({ readGate: { allowed: false, reason: 'not_public_access' } });
        expect(bookMeta(gated)).toBe('Borrow or buy from a library or retailer');
    });

    it('falls back to nothing rather than an empty author string', () => {
        expect(bookMeta(entry({ authors: [] }))).toBe(null);
    });

    it('prefers the gate message over the runtime, since the gate is the constraint', () => {
        const gated = entry({
            contentType: 'audiobook',
            runtimeSeconds: 3600,
            readGate: { allowed: false, reason: 'unknown_access' },
        });
        expect(bookMeta(gated)).toBe('Availability unknown — check the publisher');
    });
});
