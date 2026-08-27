/*
 * Copyright (C) Contributors to the Suwayomi project
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */

import { describe, expect, it } from 'vitest';
import {
    COMPLETE_FRACTION,
    formatTextProgress,
    shouldPersistTextPosition,
    toTextPosition,
} from '@/features/reader-text/TextProgress.ts';

describe('toTextPosition', () => {
    it('carries the CFI as the locator', () => {
        const position = toTextPosition({ cfi: 'epubcfi(/6/4!/4/2/2[c01]/1:0)', fraction: 0.1 });
        expect(position.locator).toBe('epubcfi(/6/4!/4/2/2[c01]/1:0)');
    });

    it('rounds the fraction into a whole percent', () => {
        expect(toTextPosition({ fraction: 0.4449 }).percent).toBe(44);
        expect(toTextPosition({ fraction: 0.4451 }).percent).toBe(45);
    });

    it('clamps a fraction outside 0..1', () => {
        expect(toTextPosition({ fraction: -3 }).percent).toBe(0);
        expect(toTextPosition({ fraction: 42 }).percent).toBe(100);
    });

    it('treats a missing fraction as the start rather than NaN', () => {
        const position = toTextPosition({ cfi: 'x' });
        expect(position.percent).toBe(0);
        expect(position.page).toBe(0);
    });

    it('uses the location index as the integer page column', () => {
        // The progress row stores an integer page for every format; for text
        // that is foliate's location index, which is stable across font sizes.
        expect(toTextPosition({ fraction: 0.5, location: { current: 87, total: 190 } }).page).toBe(87);
    });

    it('marks the book read only at the very end', () => {
        expect(toTextPosition({ fraction: 0.98 }).isRead).toBe(false);
        expect(toTextPosition({ fraction: COMPLETE_FRACTION }).isRead).toBe(true);
        expect(toTextPosition({ fraction: 1 }).isRead).toBe(true);
    });

    it('keeps the table-of-contents label for the reader chrome', () => {
        expect(toTextPosition({ fraction: 0.2, tocItem: { label: ' Chapter 3 ' } }).label).toBe('Chapter 3');
        expect(toTextPosition({ fraction: 0.2, tocItem: null }).label).toBeNull();
    });
});

describe('shouldPersistTextPosition', () => {
    const at = (fraction: number, cfi = `cfi-${fraction}`) => toTextPosition({ fraction, cfi });

    it('persists the first position', () => {
        expect(shouldPersistTextPosition(null, at(0.1))).toBe(true);
    });

    it('does not persist a position that has not moved', () => {
        const position = at(0.4);
        expect(shouldPersistTextPosition(position, position)).toBe(false);
    });

    it('does not persist sub-percent movement', () => {
        // A paginated book fires relocate on every page turn. Writing each one
        // would be a Supabase round trip per tap.
        expect(shouldPersistTextPosition(at(0.4), at(0.4029))).toBe(false);
    });

    it('persists once a whole percent has passed', () => {
        expect(shouldPersistTextPosition(at(0.4), at(0.41))).toBe(true);
    });

    it('persists reaching the end even if the percent barely moved', () => {
        expect(shouldPersistTextPosition(at(0.996), at(1))).toBe(true);
    });

    it('persists a backward jump so a re-read is recorded', () => {
        expect(shouldPersistTextPosition(at(0.8), at(0.2))).toBe(true);
    });

    it('does not persist a position with no locator', () => {
        // Without a locator there is nothing to resume from, and writing it
        // would overwrite a good locator with null.
        expect(shouldPersistTextPosition(at(0.1), toTextPosition({ fraction: 0.9 }))).toBe(false);
    });
});

describe('formatTextProgress', () => {
    it('reads as a percentage with the chapter label', () => {
        expect(formatTextProgress(toTextPosition({ fraction: 0.372, tocItem: { label: 'Chapter 5' } }))).toBe(
            'Chapter 5 · 37%',
        );
    });

    it('falls back to the percentage alone', () => {
        expect(formatTextProgress(toTextPosition({ fraction: 0.05 }))).toBe('5%');
    });
});
