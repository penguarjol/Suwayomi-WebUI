/*
 * Copyright (C) Contributors to the Suwayomi project
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */

import { supabase } from '@/lib/SupabaseClient.ts';

/**
 * Admin side of creator cash payouts (ADR-0009). Disbursement itself happens
 * out of band through the payment provider; this only moves the request's
 * state and, on reject, releases the hold back to the creator's ledger.
 *
 * Both RPCs are admin-gated server-side, so this module carries no
 * authorization logic of its own.
 */

export const PAYOUT_STATUSES = ['requested', 'processing', 'paid', 'rejected'] as const;
export type PayoutRequestStatus = (typeof PAYOUT_STATUSES)[number];

/** The states an admin can move a request into; 'requested' is the entry state. */
export const PAYOUT_ACTIONS = ['processing', 'paid', 'rejected'] as const;
export type PayoutAction = (typeof PAYOUT_ACTIONS)[number];

export interface PayoutRequest {
    id: string;
    creator_id: string;
    display_name: string;
    payout_email: string | null;
    amount_cents: number;
    status: PayoutRequestStatus;
    note: string | null;
    created_at: string;
    processed_at: string | null;
    balance_cents: number;
}

export type ResolveResult = 'ok' | 'unchanged' | 'already_paid' | 'forbidden' | 'not_found' | 'invalid' | 'error';

export const formatCents = (cents: number): string =>
    (cents / 100).toLocaleString(undefined, { style: 'currency', currency: 'USD' });

/**
 * Whether an action is still meaningful for a request in this state. Keeps the
 * UI from offering a button the RPC will only refuse: 'paid' is terminal, and
 * re-applying the current status is a no-op.
 */
export const canApply = (status: PayoutRequestStatus, action: PayoutAction): boolean => {
    if (status === 'paid') return false;
    if (status === 'rejected') return action !== 'rejected';
    return status !== action;
};

export const isOpen = (status: PayoutRequestStatus): boolean => status === 'requested' || status === 'processing';

export async function listPayouts(status?: PayoutRequestStatus): Promise<PayoutRequest[]> {
    const { data, error } = await supabase.rpc('admin_list_payouts', { p_status: status ?? null });
    if (error) throw error;
    return (data ?? []) as PayoutRequest[];
}

export async function resolvePayout(id: string, action: PayoutAction, note: string): Promise<ResolveResult> {
    const { data, error } = await supabase.rpc('resolve_payout', {
        p_id: id,
        p_status: action,
        p_note: note || null,
    });
    if (error) return 'error';
    return (data ?? 'error') as ResolveResult;
}
