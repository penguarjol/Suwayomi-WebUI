/*
 * Copyright (C) Contributors to the Suwayomi project
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */

import { describe, expect, it } from 'vitest';
import {
    CONTENT_MODES,
    modeForInterests,
    modeAppliesTo,
    modeLabel,
    normalizeMode,
    railFitsMode,
    resolveMode,
} from '@/features/catalog/ContentMode.ts';

describe('normalizeMode', () => {
    it('accepts every known mode', () => {
        for (const mode of CONTENT_MODES) {
            expect(normalizeMode(mode)).toBe(mode);
        }
    });

    it('falls back to all for anything else', () => {
        expect(normalizeMode('comics')).toBe('all');
        expect(normalizeMode(null)).toBe('all');
        expect(normalizeMode(undefined)).toBe('all');
        expect(normalizeMode(7)).toBe('all');
    });
});

describe('resolveMode', () => {
    it('prefers the profile value, which follows the user across devices', () => {
        expect(resolveMode({ profile: 'books', cached: 'manga' })).toBe('books');
    });

    it('uses the cached value while the profile is still loading', () => {
        // Otherwise the first paint is always "all" and then flips, which reads
        // as the app forgetting the user's choice.
        expect(resolveMode({ profile: undefined, cached: 'manga' })).toBe('manga');
    });

    it('defaults to all when neither is known', () => {
        expect(resolveMode({ profile: undefined, cached: null })).toBe('all');
    });

    it('does not let a stale cache override an explicit profile default', () => {
        expect(resolveMode({ profile: 'all', cached: 'novels' })).toBe('all');
    });
});

describe('modeForInterests', () => {
    it('maps a single interest to its mode', () => {
        expect(modeForInterests(['manga'])).toBe('manga');
        expect(modeForInterests(['books'])).toBe('books');
        expect(modeForInterests(['novels'])).toBe('novels');
    });

    it('maps several interests to all rather than picking a winner', () => {
        expect(modeForInterests(['manga', 'books'])).toBe('all');
    });

    it('maps no answer to all', () => {
        expect(modeForInterests([])).toBe('all');
    });
});

describe('railFitsMode', () => {
    it('shows every rail in all mode', () => {
        expect(railFitsMode('manga', 'all')).toBe(true);
        expect(railFitsMode('books', 'all')).toBe(true);
    });

    it('hides a rail whose format the user did not ask for', () => {
        // The anti-spam guarantee: a manga-only reader never sees a book rail
        // except through the explicit cross-format rail.
        expect(railFitsMode('books', 'manga')).toBe(false);
        expect(railFitsMode('manga', 'books')).toBe(false);
    });

    it('keeps universal rails in every mode', () => {
        // Community, Originals, and Continue Reading are not format-specific.
        expect(railFitsMode('any', 'manga')).toBe(true);
        expect(railFitsMode('any', 'books')).toBe(true);
    });
});

describe('modeLabel', () => {
    it('reads as a user-facing noun', () => {
        expect(modeLabel('all')).toBe('Everything');
        expect(modeLabel('manga')).toBe('Manga');
        expect(modeLabel('books')).toBe('Books');
        expect(modeLabel('novels')).toBe('Novels');
    });
});

describe('modeAppliesTo', () => {
    it('applies on the routes the mode actually filters', () => {
        expect(modeAppliesTo('/home')).toBe(true);
        expect(modeAppliesTo('/library')).toBe(true);
        expect(modeAppliesTo('/browse')).toBe(true);
        expect(modeAppliesTo('/books')).toBe(true);
    });

    it('applies to nested routes of those sections', () => {
        expect(modeAppliesTo('/library/1')).toBe(true);
        expect(modeAppliesTo('/browse/search')).toBe(true);
    });

    it('does not apply where the control would be inert', () => {
        expect(modeAppliesTo('/settings')).toBe(false);
        expect(modeAppliesTo('/manga/12')).toBe(false);
        expect(modeAppliesTo('/store')).toBe(false);
    });

    it('does not match a route that merely shares a prefix', () => {
        expect(modeAppliesTo('/homework')).toBe(false);
        expect(modeAppliesTo('/bookstore')).toBe(false);
    });
});
