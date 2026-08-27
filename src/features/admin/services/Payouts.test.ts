/*
 * Copyright (C) Contributors to the Suwayomi project
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */

import { describe, expect, it } from 'vitest';
import { canApply, formatCents, isOpen } from '@/features/admin/services/Payouts.ts';

describe('formatCents', () => {
    it('renders cents as currency', () => {
        expect(formatCents(500)).toBe('$5.00');
        expect(formatCents(123456)).toBe('$1,234.56');
    });

    it('does not round away sub-dollar amounts', () => {
        expect(formatCents(1)).toBe('$0.01');
    });
});

describe('canApply', () => {
    it('treats paid as terminal, since the money has already left', () => {
        expect(canApply('paid', 'rejected')).toBe(false);
        expect(canApply('paid', 'processing')).toBe(false);
        expect(canApply('paid', 'paid')).toBe(false);
    });

    it('hides the action that matches the current status', () => {
        expect(canApply('processing', 'processing')).toBe(false);
        expect(canApply('requested', 'processing')).toBe(true);
    });

    it('allows a rejected request to be revived, but not re-rejected', () => {
        // Re-rejecting would attempt a second reversal of the same hold.
        expect(canApply('rejected', 'rejected')).toBe(false);
        expect(canApply('rejected', 'processing')).toBe(true);
        expect(canApply('rejected', 'paid')).toBe(true);
    });

    it('offers every forward action on a fresh request', () => {
        expect(canApply('requested', 'paid')).toBe(true);
        expect(canApply('requested', 'rejected')).toBe(true);
    });
});

describe('isOpen', () => {
    it('counts only unresolved requests as queue work', () => {
        expect(isOpen('requested')).toBe(true);
        expect(isOpen('processing')).toBe(true);
        expect(isOpen('paid')).toBe(false);
        expect(isOpen('rejected')).toBe(false);
    });
});
