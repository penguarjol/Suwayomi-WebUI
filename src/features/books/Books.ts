/*
 * Copyright (C) Contributors to the Suwayomi project
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */

/**
 * Client view of the Gatekeeper's book domain.
 *
 * The entry shape mirrors `Suwayomi-Gatekeeper/src/books/entry.js` exactly, and
 * `readGate` is the server's decision — the client renders it, it never derives
 * it. A client that decided readability for itself would be a client that could
 * be told to serve anything.
 */

import type { CatalogRef, ContentType, SourceKind } from '@/features/catalog/CatalogRef.ts';

export interface ReadGate {
    allowed: boolean;
    reason: string;
}

export interface BookEntry {
    contentType: ContentType;
    sourceKind: SourceKind;
    externalId: string;
    title: string;
    authors: string[];
    coverUrl: string | null;
    description: string | null;
    language: string | null;
    publishedYear: number | null;
    runtimeSeconds: number | null;
    readGate: ReadGate;
    links: { info: string | null; download: string | null };
}

export interface BookSource {
    sourceKind: SourceKind;
    displayName: string;
    contentType: ContentType;
}

export interface BookSearchResponse {
    entries: BookEntry[];
    /** Sources that failed. Surfaced in the UI so a dead source is visible. */
    failures: { sourceKind: string; error: string }[];
}

export interface BookSearchArgs {
    query: string;
    page?: number;
    sourceKinds?: SourceKind[];
}

export function bookSearchPath({ query, page, sourceKinds }: BookSearchArgs): string {
    const params = new URLSearchParams({ q: query });
    if (page && page > 1) {
        params.set('page', String(page));
    }
    if (sourceKinds?.length) {
        params.set('source', sourceKinds.join(','));
    }
    return `/api/books/search?${params.toString()}`;
}

export interface BookShelfArgs {
    page?: number;
    sourceKinds?: SourceKind[];
}

/** Query-less shelf, for a Home rail or the Books landing page. */
export function bookPopularPath({ page, sourceKinds }: BookShelfArgs = {}): string {
    const params = new URLSearchParams();
    if (page && page > 1) {
        params.set('page', String(page));
    }
    if (sourceKinds?.length) {
        params.set('source', sourceKinds.join(','));
    }
    const query = params.toString();
    return query ? `/api/books/popular?${query}` : '/api/books/popular';
}

/** Single-entry lookup, for a deep link or a saved library row. */
export const bookEntryPath = (sourceKind: SourceKind, externalId: string): string =>
    `/api/books/entry/${sourceKind}?${new URLSearchParams({ id: externalId }).toString()}`;

/**
 * Where the reader fetches bytes. The id is a query parameter because Standard
 * Ebooks ids contain a slash. Returns null when the gate refuses the entry, so
 * a caller cannot accidentally request text we may not serve.
 */
export function bookFilePath(entry: BookEntry): string | null {
    if (!entry.readGate.allowed) {
        return null;
    }
    return `/api/books/file/${entry.sourceKind}?${new URLSearchParams({ id: entry.externalId }).toString()}`;
}

export const bookEntryToRef = (entry: BookEntry): CatalogRef => ({
    contentType: entry.contentType,
    sourceKind: entry.sourceKind,
    externalId: entry.externalId,
});

export function partitionByReadability(entries: BookEntry[]): { readable: BookEntry[]; linkOut: BookEntry[] } {
    return {
        readable: entries.filter((entry) => entry.readGate.allowed),
        linkOut: entries.filter((entry) => !entry.readGate.allowed),
    };
}

export interface SourceGroup {
    sourceKind: SourceKind;
    entries: BookEntry[];
}

/** One source per rail, so a rail never mixes formats. */
export function groupBySource(entries: BookEntry[]): SourceGroup[] {
    const groups = new Map<SourceKind, BookEntry[]>();
    for (const entry of entries) {
        const existing = groups.get(entry.sourceKind);
        if (existing) {
            existing.push(entry);
        } else {
            groups.set(entry.sourceKind, [entry]);
        }
    }
    return [...groups].map(([sourceKind, grouped]) => ({ sourceKind, entries: grouped }));
}

const LINK_OUT_LABELS: Record<string, string> = {
    not_public_access: 'Borrow or buy from a library or retailer',
    unknown_access: 'Availability unknown — check the publisher',
    forbidden_source: 'Not available here',
};

/**
 * What the card offers when full text is gated. Deliberately never says the
 * title can be read in-app.
 */
export const linkOutLabel = (reason: string): string => LINK_OUT_LABELS[reason] ?? 'View details';
