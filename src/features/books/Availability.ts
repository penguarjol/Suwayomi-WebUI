/*
 * Copyright (C) Contributors to the Suwayomi project
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */

/**
 * Where to legitimately get a book the read gate will not open (ADR-0013).
 *
 * The gate is deliberately strict, which leaves commercial titles as metadata
 * only. Showing a reader that a book exists and then stopping is the worst of
 * both worlds: it neither serves them nor sends the demand anywhere. Borrowing
 * is listed first because a library card makes most of these free today and
 * most people do not know Libby exists.
 *
 * Every destination is a *search* URL, not a guessed product page: no retailer
 * exposes a stable id-to-URL mapping, and a 404 is worse than a result list the
 * reader can choose from. For the same reason these are keyed on title plus
 * author rather than an ISBN — an Open Library work spans every edition, so any
 * single ISBN picks an arbitrary one (often the wrong language).
 *
 * No affiliate codes. Adding them is a revenue decision with disclosure
 * obligations, not something to slip into a link builder.
 */

import type { BookEntry } from '@/features/books/Books.ts';

export type AvailabilityKind = 'borrow' | 'buy' | 'info';

export interface AvailabilityOption {
    id: string;
    label: string;
    detail: string;
    url: string;
    kind: AvailabilityKind;
}

/** What we send a third-party catalog. Title plus one author searches best. */
export function availabilityQuery(entry: BookEntry): string {
    const author = entry.authors.map((name) => name.trim()).find((name) => name.length > 0);
    return [entry.title.trim(), author].filter(Boolean).join(' ');
}

const searchUrl = (base: string, param: string, query: string): string =>
    `${base}?${new URLSearchParams({ [param]: query }).toString()}`;

export function availabilityOptions(entry: BookEntry): AvailabilityOption[] {
    if (entry.readGate.allowed) {
        return [];
    }

    const query = availabilityQuery(entry);
    const listening = entry.contentType === 'audiobook';
    const copy = listening ? 'audiobook' : 'ebook';

    const options: AvailabilityOption[] = [
        {
            id: 'libby',
            kind: 'borrow',
            label: 'Borrow free with a library card',
            detail: `Libby and OverDrive lend the ${copy} through most public libraries.`,
            url: searchUrl('https://www.overdrive.com/search', 'q', query),
        },
        {
            id: 'worldcat',
            kind: 'borrow',
            label: 'Find it in a library near you',
            detail: 'WorldCat searches the catalogs of libraries worldwide.',
            url: searchUrl('https://search.worldcat.org/search', 'q', query),
        },
        {
            id: 'bookshop',
            kind: 'buy',
            label: 'Buy from an independent bookstore',
            detail: 'Bookshop.org splits its margin with local bookshops.',
            url: searchUrl('https://bookshop.org/search', 'keywords', query),
        },
        {
            id: 'googlebooks',
            kind: 'buy',
            label: 'Compare retailers',
            detail: `Google Books lists the ${copy} across sellers in your region.`,
            url: `https://www.google.com/search?${new URLSearchParams({ tbm: 'bks', q: query }).toString()}`,
        },
    ];

    if (entry.links.info) {
        options.push({
            id: 'source',
            kind: 'info',
            label: 'More about this book',
            detail: 'Editions, subjects and reviews on the source catalog.',
            url: entry.links.info,
        });
    }

    return options;
}

/**
 * Upgrades the generic OverDrive search to the title's own Libby share link,
 * which names the libraries near the reader that hold it.
 *
 * A null link is the normal case, not a failure: the Title Link credential is
 * optional, and OverDrive does not carry most of the public-domain catalog. The
 * plain search link already works, so absence changes nothing.
 */
export function withLibbyLink(options: AvailabilityOption[], shareUrl: string | null): AvailabilityOption[] {
    if (!shareUrl) {
        return options;
    }

    return options.map((option) =>
        option.id === 'libby'
            ? {
                  ...option,
                  url: shareUrl,
                  detail: 'See which libraries near you have it, then borrow it in Libby.',
              }
            : option,
    );
}
