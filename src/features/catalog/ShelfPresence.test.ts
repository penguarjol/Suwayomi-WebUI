/*
 * Copyright (C) Contributors to the Suwayomi project
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */

import { describe, expect, it } from 'vitest';
import { isPageEmpty } from '@/features/catalog/ShelfPresence.tsx';

describe('isPageEmpty', () => {
    it('is empty when every shelf answered and found nothing', () => {
        expect(isPageEmpty(['empty', 'empty'])).toBe(true);
    });

    it('is not empty while a shelf is still loading', () => {
        // Otherwise the empty state flashes before content arrives, which is
        // worse than a brief blank space.
        expect(isPageEmpty(['empty', 'pending'])).toBe(false);
    });

    it('is not empty when any shelf found something', () => {
        expect(isPageEmpty(['empty', 'filled', 'empty'])).toBe(false);
    });

    it('is not empty before any shelf has registered', () => {
        // A page that has not mounted its rails yet has not proven anything.
        expect(isPageEmpty([])).toBe(false);
    });
});
