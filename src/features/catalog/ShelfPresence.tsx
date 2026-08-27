/*
 * Copyright (C) Contributors to the Suwayomi project
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */

/**
 * Lets a page know whether any of its shelves found anything.
 *
 * Rails self-hide when empty, which is right for one rail and wrong for a
 * page: a run where every rail is empty renders as a blank screen that reads
 * as broken rather than new. Rails report in, and the page decides whether to
 * show an empty state.
 *
 * Outside a provider the hook is inert, so a rail used elsewhere is unaffected.
 */

import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

export type ShelfState = 'pending' | 'filled' | 'empty';

/** A page is empty only once every shelf has answered and none found content. */
export function isPageEmpty(states: readonly ShelfState[]): boolean {
    if (states.length === 0) {
        return false;
    }
    return states.every((state) => state === 'empty');
}

interface ShelfPresenceApi {
    report: (id: string, state: ShelfState) => void;
    forget: (id: string) => void;
}

const ShelfPresenceContext = createContext<ShelfPresenceApi | null>(null);
const ShelfStatesContext = createContext<readonly ShelfState[]>([]);

export const ShelfPresenceProvider = ({ children }: { children: ReactNode }) => {
    const [states, setStates] = useState<Record<string, ShelfState>>({});

    const api = useMemo<ShelfPresenceApi>(
        () => ({
            report: (id, state) =>
                setStates((current) => (current[id] === state ? current : { ...current, [id]: state })),
            forget: (id) =>
                setStates((current) => {
                    if (!(id in current)) return current;
                    const next = { ...current };
                    delete next[id];
                    return next;
                }),
        }),
        [],
    );

    const values = useMemo(() => Object.values(states), [states]);

    return (
        <ShelfPresenceContext.Provider value={api}>
            <ShelfStatesContext.Provider value={values}>{children}</ShelfStatesContext.Provider>
        </ShelfPresenceContext.Provider>
    );
};

/** Called by a rail to declare what it found. */
export function useShelfReport(id: string, state: ShelfState): void {
    const api = useContext(ShelfPresenceContext);

    useEffect(() => {
        api?.report(id, state);
    }, [api, id, state]);

    useEffect(() => () => api?.forget(id), [api, id]);
}

/** Called by the page to decide whether to render an empty state. */
export function usePageIsEmpty(): boolean {
    return isPageEmpty(useContext(ShelfStatesContext));
}
