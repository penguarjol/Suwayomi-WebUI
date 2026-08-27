/*
 * Copyright (C) Contributors to the Suwayomi project
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */

import { describe, expect, it } from 'vitest';
import {
    STABLE_VIEWPORT_HEIGHT,
    VIEWPORT_HEIGHT,
    stableViewportHeight,
    viewportHeight,
} from '@/base/utils/Viewport.ts';

describe('viewportHeight', () => {
    it('uses the dynamic unit, so mobile chrome never clips the bottom edge', () => {
        expect(VIEWPORT_HEIGHT).toBe('100dvh');
        expect(viewportHeight()).toBe('100dvh');
    });

    it('subtracts a pixel offset for app chrome', () => {
        expect(viewportHeight(64)).toBe('calc(100dvh - 64px)');
    });

    it('accepts an already-formatted offset expression', () => {
        expect(viewportHeight('env(safe-area-inset-bottom)')).toBe('calc(100dvh - env(safe-area-inset-bottom))');
    });

    it('emits no calc() for a zero offset, since calc(100dvh - 0px) is noise', () => {
        expect(viewportHeight(0)).toBe('100dvh');
    });
});

describe('stableViewportHeight', () => {
    it('uses the small-viewport unit, which does not resize mid-scroll', () => {
        // The reader must not re-lay-out its pages while the URL bar hides.
        expect(STABLE_VIEWPORT_HEIGHT).toBe('100svh');
        expect(stableViewportHeight()).toBe('100svh');
        expect(stableViewportHeight(48)).toBe('calc(100svh - 48px)');
    });
});
