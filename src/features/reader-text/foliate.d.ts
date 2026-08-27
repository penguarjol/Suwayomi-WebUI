/*
 * Copyright (C) Contributors to the Suwayomi project
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */

/**
 * foliate-js ships no types. Declared narrowly: only the surface the text
 * reader actually drives, so an upstream change breaks the build here rather
 * than surfacing as a runtime `undefined is not a function`.
 *
 * Contract with `node_modules/foliate-js/view.js` (the `foliate-view` custom
 * element) and `paginator.js` (the renderer).
 */

declare module 'foliate-js/view.js';

interface FoliateRenderer {
    setAttribute(name: 'flow' | 'gap' | 'margin' | 'max-inline-size' | 'max-block-size', value: string): void;
    setStyles?(css: string): void;
    next(): Promise<void>;
    prev(): Promise<void>;
}

interface FoliateBookMetadata {
    title?: string | Record<string, string>;
    author?: unknown;
    language?: string | string[];
}

interface FoliateView extends HTMLElement {
    book?: { metadata?: FoliateBookMetadata; dir?: string };
    renderer?: FoliateRenderer;
    open(source: Blob | File | string): Promise<void>;
    close(): void;
    init(options: { lastLocation?: string | null; showTextStart?: boolean }): Promise<void>;
    goTo(target: string | number): Promise<unknown>;
    goToFraction(fraction: number): Promise<void>;
    next(distance?: number): Promise<void>;
    prev(distance?: number): Promise<void>;
    goLeft(): Promise<void>;
    goRight(): Promise<void>;
}
