/*
 * Copyright (C) Contributors to the Suwayomi project
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */

import GlobalStyles from '@mui/material/GlobalStyles';
import useMediaQuery from '@mui/material/useMediaQuery';

export const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';

/**
 * Durations are collapsed rather than removed. `transition: none` suppresses the
 * `transitionend` event, and MUI's Collapse/Slide/Modal drive their unmount off
 * that event — killing it outright leaves those components mounted forever.
 * A near-zero duration is imperceptible and still fires.
 */
const NEAR_ZERO = '0.01ms !important';

export const reducedMotionCss = () =>
    ({
        [`@media ${REDUCED_MOTION_QUERY}`]: {
            '*, *::before, *::after': {
                animationDuration: NEAR_ZERO,
                animationDelay: NEAR_ZERO,
                animationIterationCount: '1 !important',
                transitionDuration: NEAR_ZERO,
                transitionDelay: NEAR_ZERO,
                scrollBehavior: 'auto !important',
            },
        },
    }) as const;

/** Mount once, next to CssBaseline. */
export const ReducedMotionStyles = () => <GlobalStyles styles={reducedMotionCss()} />;

export const prefersReducedMotion = (): boolean =>
    typeof window !== 'undefined' && !!window.matchMedia && window.matchMedia(REDUCED_MOTION_QUERY).matches;

export const usePrefersReducedMotion = (): boolean => useMediaQuery(REDUCED_MOTION_QUERY);

/**
 * CSS `scroll-behavior` does not govern programmatic scrolls, so JS callers pick
 * their behaviour explicitly.
 */
export const scrollBehavior = (): ScrollBehavior => (prefersReducedMotion() ? 'auto' : 'smooth');
