/*
 * Copyright (C) Contributors to the Suwayomi project
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */

/**
 * A source-agnostic reference to one catalog entity.
 *
 * The engine's integer `manga_id` cannot name a book, so per-user state is keyed
 * by which catalog an id belongs to plus the id itself. Identity is
 * `(sourceKind, externalId)`; `contentType` is an attribute used for filtering
 * and reader dispatch, not part of the key.
 *
 * Contract with `supabase/migrations/20260827130000_multi_format_catalog_ref.sql`
 * — the two vocabularies below must stay in sync with the check constraints
 * there, or writes fail as check violations.
 */

export const CONTENT_TYPES = ['manga', 'comic', 'novel', 'book', 'audiobook', 'other'] as const;
export type ContentType = (typeof CONTENT_TYPES)[number];

export const SOURCE_KINDS = [
    'engine',
    'original',
    'openlibrary',
    'gutenberg',
    'standardebooks',
    'librivox',
    'opds',
] as const;
export type SourceKind = (typeof SOURCE_KINDS)[number];

export interface CatalogRef {
    contentType: ContentType;
    sourceKind: SourceKind;
    externalId: string;
}

/** The persisted content mode. Not a content type — it groups several. */
export type ContentMode = 'all' | 'manga' | 'books' | 'novels';

const MODE_CONTENT_TYPES: Record<Exclude<ContentMode, 'all'>, readonly ContentType[]> = {
    manga: ['manga', 'comic'],
    books: ['book', 'audiobook'],
    novels: ['novel'],
};

const KEY_SEPARATOR = '::';

export const engineRef = (mangaId: number): CatalogRef => ({
    contentType: 'manga',
    sourceKind: 'engine',
    externalId: String(mangaId),
});

/** Stable map/set key for a ref. Deliberately excludes contentType. */
export const refKey = (ref: Pick<CatalogRef, 'sourceKind' | 'externalId'>): string =>
    `${ref.sourceKind}${KEY_SEPARATOR}${ref.externalId}`;

export function parseRefKey(key: string): Pick<CatalogRef, 'sourceKind' | 'externalId'> | null {
    const separatorAt = key.indexOf(KEY_SEPARATOR);
    if (separatorAt <= 0) {
        return null;
    }

    const sourceKind = key.slice(0, separatorAt) as SourceKind;
    const externalId = key.slice(separatorAt + KEY_SEPARATOR.length);
    if (!SOURCE_KINDS.includes(sourceKind) || !externalId) {
        return null;
    }

    return { sourceKind, externalId };
}

interface CatalogRefRow {
    content_type?: string | null;
    source_kind?: string | null;
    external_id?: string | null;
    manga_id?: number | null;
}

/**
 * Reads a ref out of a database row, tolerating rows written before the
 * catalog-ref migration (which have only `manga_id`).
 */
export function rowToRef(row: CatalogRefRow): CatalogRef | null {
    const sourceKind = SOURCE_KINDS.includes(row.source_kind as SourceKind)
        ? (row.source_kind as SourceKind)
        : 'engine';
    const externalId = row.external_id ?? (row.manga_id != null ? String(row.manga_id) : null);

    if (!externalId) {
        return null;
    }

    const contentType = CONTENT_TYPES.includes(row.content_type as ContentType)
        ? (row.content_type as ContentType)
        : 'manga';

    return { contentType, sourceKind, externalId };
}

export const matchesMode = (ref: Pick<CatalogRef, 'contentType'>, mode: ContentMode): boolean =>
    mode === 'all' || MODE_CONTENT_TYPES[mode].includes(ref.contentType);

/** Whether a format renders as reflowable text rather than page images. */
export const isTextFormat = (contentType: ContentType): boolean => contentType === 'book' || contentType === 'novel';
