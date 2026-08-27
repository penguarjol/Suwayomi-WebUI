/*
 * Copyright (C) Contributors to the Suwayomi project
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */

import { afterEach, describe, expect, it, vi } from 'vitest';
import {
    REDUCED_MOTION_QUERY,
    prefersReducedMotion,
    reducedMotionCss,
    scrollBehavior,
} from '@/features/theme/ReducedMotion.tsx';

const stubMatchMedia = (matches: boolean) => {
    const matchMedia = vi.fn().mockReturnValue({ matches } as MediaQueryList);
    vi.stubGlobal('window', { matchMedia });
    return matchMedia;
};

afterEach(() => {
    vi.unstubAllGlobals();
});

describe('reducedMotionCss', () => {
    it('collapses durations instead of removing transitions', () => {
        // `transition: none` suppresses transitionend, which MUI's Collapse and
        // Slide rely on to unmount. A near-zero duration still fires it.
        const rules = reducedMotionCss()[`@media ${REDUCED_MOTION_QUERY}`]['*, *::before, *::after'];

        expect(rules.transitionDuration).toBe('0.01ms !important');
        expect(rules.animationDuration).toBe('0.01ms !important');
        expect(Object.values(rules)).not.toContain('none !important');
    });

    it('stops infinite decorative loops', () => {
        const rules = reducedMotionCss()[`@media ${REDUCED_MOTION_QUERY}`]['*, *::before, *::after'];

        expect(rules.animationIterationCount).toBe('1 !important');
    });

    it('targets the reduce keyword, not no-preference', () => {
        expect(REDUCED_MOTION_QUERY).toBe('(prefers-reduced-motion: reduce)');
    });
});

describe('prefersReducedMotion', () => {
    it('reports the media-query result', () => {
        const matchMedia = stubMatchMedia(true);

        expect(prefersReducedMotion()).toBe(true);
        expect(matchMedia).toHaveBeenCalledWith(REDUCED_MOTION_QUERY);
    });

    it('is false when the user expressed no preference', () => {
        stubMatchMedia(false);

        expect(prefersReducedMotion()).toBe(false);
    });

    it('does not throw where matchMedia is unavailable', () => {
        vi.stubGlobal('window', {});

        expect(prefersReducedMotion()).toBe(false);
    });
});

describe('scrollBehavior', () => {
    it('jumps instead of animating when motion is reduced', () => {
        stubMatchMedia(true);

        expect(scrollBehavior()).toBe('auto');
    });

    it('animates by default', () => {
        stubMatchMedia(false);

        expect(scrollBehavior()).toBe('smooth');
    });
});
