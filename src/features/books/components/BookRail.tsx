/*
 * Copyright (C) Contributors to the Suwayomi project
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */

import { ReactNode, useEffect, useState } from 'react';
import Typography from '@mui/material/Typography';
import { Rail } from '@/features/catalog/components/Rail.tsx';
import { EntityCard } from '@/features/catalog/components/EntityCard.tsx';
import { detailRouteFor } from '@/features/catalog/ReaderRoute.ts';
import { type ShelfState, useShelfReport } from '@/features/catalog/ShelfPresence.tsx';
import { type BookEntry, bookEntryToRef, linkOutLabel } from '@/features/books/Books.ts';

/**
 * A shelf of books, rendered through the same card as manga.
 *
 * One rail holds one source, so a rail never mixes formats internally.
 * Cross-format discovery is a separate, explicit rail (ADR-0013).
 */

const runtimeLabel = (seconds: number): string => {
    const hours = Math.round(seconds / 3600);
    return hours >= 1 ? `${hours}h listen` : 'Under an hour';
};

/** The card's second line. Never claims a gated title is readable here. */
export function bookMeta(entry: BookEntry): string | null {
    if (!entry.readGate.allowed) {
        return linkOutLabel(entry.readGate.reason);
    }
    if (entry.runtimeSeconds) {
        return runtimeLabel(entry.runtimeSeconds);
    }
    return entry.authors[0] ?? null;
}

export interface BookRailProps {
    title: string;
    icon?: ReactNode;
    action?: ReactNode;
    load: () => Promise<BookEntry[]>;
    limit?: number;
    /** Shown instead of the shelf when the source has nothing (or is down). */
    emptyState?: ReactNode;
}

export const BookRail = ({ title, icon, action, load, limit = 16, emptyState }: BookRailProps) => {
    const [entries, setEntries] = useState<BookEntry[]>([]);
    const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading');

    useEffect(() => {
        let active = true;
        load()
            .then((list) => {
                if (active) {
                    setEntries(list.slice(0, limit));
                    setState('ready');
                }
            })
            .catch(() => {
                // A dead source must not blank the page, but it also must not
                // masquerade as "nothing here".
                if (active) setState('failed');
            });
        return () => {
            active = false;
        };
    }, [limit]);

    let shelfState: ShelfState = 'pending';
    if (state !== 'loading') {
        shelfState = entries.length ? 'filled' : 'empty';
    }
    useShelfReport(`book:${title}`, shelfState);

    if (state === 'loading') return null;

    if (state === 'failed') {
        return (
            <Rail
                title={title}
                icon={icon}
                isEmpty
                emptyState={
                    <Typography variant="body2" color="text.secondary">
                        This source is not responding right now. Try again shortly.
                    </Typography>
                }
            >
                {null}
            </Rail>
        );
    }

    return (
        <Rail title={title} icon={icon} action={action} isEmpty={entries.length === 0} emptyState={emptyState}>
            {entries.map((entry) => (
                <EntityCard
                    key={`${entry.sourceKind}:${entry.externalId}`}
                    title={entry.title}
                    to={detailRouteFor(bookEntryToRef(entry))}
                    coverUrl={entry.coverUrl}
                    meta={bookMeta(entry)}
                    contentType={entry.contentType}
                    showFormatBadge
                />
            ))}
        </Rail>
    );
};
