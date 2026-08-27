/*
 * Copyright (C) Contributors to the Suwayomi project
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */

/**
 * Turns a foliate `relocate` event into a progress position.
 *
 * Reflowable text has no page numbers — the same book paginates differently at
 * a different font size — so the resumable position is a CFI locator and the
 * integer column stores foliate's location index, which is font-independent.
 *
 * Pure on purpose: a paginated book fires `relocate` on every page turn, and
 * the throttling rule that keeps that from becoming one database write per tap
 * is the part most worth testing.
 */

/** The tail of a book is front/back matter; requiring a literal 1.0 would mean books never complete. */
export const COMPLETE_FRACTION = 0.995;

/** Below this the position has not meaningfully moved. */
const PERSIST_PERCENT_STEP = 1;

export interface RelocateDetail {
    cfi?: string | null;
    fraction?: number;
    location?: { current?: number; total?: number } | null;
    tocItem?: { label?: string | null } | null;
}

export interface TextPosition {
    locator: string | null;
    /** Whole percent through the book, 0-100. */
    percent: number;
    /** Foliate's location index — the integer the progress row stores. */
    page: number;
    label: string | null;
    isRead: boolean;
}

const clampFraction = (value: unknown): number => {
    const numeric = Number(value);
    if (!Number.isFinite(numeric)) {
        return 0;
    }
    return Math.min(1, Math.max(0, numeric));
};

export function toTextPosition(detail: RelocateDetail): TextPosition {
    const fraction = clampFraction(detail.fraction);
    const location = Number(detail.location?.current);
    const label = detail.tocItem?.label?.trim();

    return {
        locator: detail.cfi ?? null,
        percent: Math.round(fraction * 100),
        page: Number.isFinite(location) ? Math.max(0, Math.round(location)) : 0,
        label: label || null,
        isRead: fraction >= COMPLETE_FRACTION,
    };
}

/**
 * Whether this position is worth a write. Persists the first position, whole-
 * percent movement in either direction, and reaching the end.
 */
export function shouldPersistTextPosition(previous: TextPosition | null, next: TextPosition): boolean {
    if (!next.locator) {
        return false;
    }
    if (!previous) {
        return true;
    }
    // Inside the completed tail the percent has stopped moving, so persist on a
    // changed locator instead — bounded, since that tail is the last 0.5%.
    if (next.isRead && next.locator !== previous.locator) {
        return true;
    }
    return Math.abs(next.percent - previous.percent) >= PERSIST_PERCENT_STEP;
}

/** What the reader chrome shows. */
export const formatTextProgress = (position: TextPosition): string =>
    position.label ? `${position.label} · ${position.percent}%` : `${position.percent}%`;
