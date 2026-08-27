/*
 * Copyright (C) Contributors to the Suwayomi project
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */

/**
 * Viewport height for full-screen layouts.
 *
 * `100vh` on mobile is the height with the browser chrome *hidden*, so a
 * full-height element is taller than the visible area and its bottom edge — the
 * reader's page controls, a dialog's confirm button — sits under the URL bar.
 * `dvh` tracks the actual visible height instead.
 *
 * One helper rather than 27 literals, so the unit is a single decision.
 */

export const VIEWPORT_HEIGHT = '100dvh';

/**
 * The height with mobile chrome *shown*. Never clipped, and — unlike `dvh` — it
 * does not change while the URL bar hides on scroll. Use it wherever a resize
 * mid-scroll would move content under the reader's finger: the reader root and
 * its per-page heights.
 */
export const STABLE_VIEWPORT_HEIGHT = '100svh';

/** @param offsetPx chrome to subtract, e.g. app bar plus bottom bar */
export const viewportHeight = (offsetPx: number | string = 0, unit: string = VIEWPORT_HEIGHT): string => {
    if (offsetPx === 0 || offsetPx === '0px') {
        return unit;
    }
    const offset = typeof offsetPx === 'number' ? `${offsetPx}px` : offsetPx;
    return `calc(${unit} - ${offset})`;
};

/** Reader-safe variant: stable under a scroll-driven chrome resize. */
export const stableViewportHeight = (offsetPx: number | string = 0): string =>
    viewportHeight(offsetPx, STABLE_VIEWPORT_HEIGHT);
