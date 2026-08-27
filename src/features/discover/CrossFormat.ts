/*
 * Copyright (C) Contributors to the Suwayomi project
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */

/**
 * Dismissal state for the single cross-format rail.
 *
 * Per mode, so hiding books while reading manga does not also hide manga
 * suggestions later. localStorage rather than the profile: this is a UI
 * preference, and a wrong answer costs one dismissed rail rather than data.
 */

import type { ContentMode } from '@/features/catalog/CatalogRef.ts';

const key = (mode: ContentMode) => `nexus.crossFormatDismissed.${mode}`;

export function isDismissed(mode: ContentMode): boolean {
    try {
        return localStorage.getItem(key(mode)) === '1';
    } catch {
        return false;
    }
}

export function dismiss(mode: ContentMode): void {
    try {
        localStorage.setItem(key(mode), '1');
    } catch {
        // Storage denied: the rail reappears next session, which is acceptable.
    }
}
