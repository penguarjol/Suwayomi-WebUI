/*
 * Copyright (C) Contributors to the Suwayomi project
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */

/**
 * I/O shell over the Gatekeeper's book routes. The path building and the entry
 * shape live in `Books.ts` and stay pure; only the fetching is here.
 */

import { apiFetch } from '@/lib/requests/client/ApiFetch.ts';
import {
    type BookEntry,
    type BookSearchArgs,
    type BookSearchResponse,
    type BookSource,
    type BookShelfArgs,
    bookEntryPath,
    bookPopularPath,
    bookSearchPath,
} from '@/features/books/Books.ts';
import type { SourceKind } from '@/features/catalog/CatalogRef.ts';

export class BookSourceUnavailableError extends Error {
    public constructor(status: number) {
        super(`Book source unavailable (HTTP ${status})`);
        this.name = 'BookSourceUnavailableError';
    }
}

export async function searchBooks(args: BookSearchArgs): Promise<BookSearchResponse> {
    const response = await apiFetch(bookSearchPath(args));
    if (!response.ok) {
        throw new BookSourceUnavailableError(response.status);
    }
    const body = (await response.json()) as Partial<BookSearchResponse>;
    return { entries: body.entries ?? [], failures: body.failures ?? [] };
}

export async function popularBooks(args: BookShelfArgs = {}): Promise<BookSearchResponse> {
    const response = await apiFetch(bookPopularPath(args));
    if (!response.ok) {
        throw new BookSourceUnavailableError(response.status);
    }
    const body = (await response.json()) as Partial<BookSearchResponse>;
    return { entries: body.entries ?? [], failures: body.failures ?? [] };
}

export async function listBookSources(): Promise<BookSource[]> {
    const response = await apiFetch('/api/books/sources');
    if (!response.ok) {
        throw new BookSourceUnavailableError(response.status);
    }
    return ((await response.json()) as { sources?: BookSource[] }).sources ?? [];
}

/**
 * Resolves one entry by identifier, for a deep link or a saved library row.
 * Returns null only when the entry genuinely does not exist; an upstream outage
 * throws, so the UI can say "try again" instead of "no longer available".
 */
export async function fetchBookEntry(sourceKind: SourceKind, externalId: string): Promise<BookEntry | null> {
    const response = await apiFetch(bookEntryPath(sourceKind, externalId));
    if (response.status === 404) {
        return null;
    }
    if (!response.ok) {
        throw new BookSourceUnavailableError(response.status);
    }
    return ((await response.json()) as { entry: BookEntry }).entry;
}

/**
 * Downloads the ebook through the Gatekeeper relay. The upstreams send no CORS
 * headers, so the reader cannot fetch them directly.
 */
export async function fetchBookFile(path: string): Promise<Blob> {
    const response = await apiFetch(path);
    if (!response.ok) {
        throw new BookSourceUnavailableError(response.status);
    }
    return response.blob();
}

/**
 * Library availability for a gated title. Never throws: the panel it feeds
 * already renders a working search link, so a failure here is a missing
 * upgrade rather than a broken page.
 */
export async function fetchLibraryAvailability(entry: BookEntry): Promise<string | null> {
    try {
        const params = new URLSearchParams({ title: entry.title, contentType: entry.contentType });
        const creator = entry.authors.find((name) => name.trim().length > 0);
        if (creator) {
            params.set('creator', creator);
        }

        const response = await apiFetch(`/api/books/availability?${params.toString()}`);
        if (!response.ok) {
            return null;
        }

        const body = (await response.json()) as { availability: { shareUrl?: string } | null };
        return body.availability?.shareUrl ?? null;
    } catch {
        return null;
    }
}
