/*
 * Copyright (C) Contributors to the Suwayomi project
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */

/**
 * Splits the library into the two things the screen renders differently:
 * engine manga, which is hydrated from the engine by id, and everything else,
 * which already carries its title and cover in the row.
 *
 * Filtering by content type rather than by source means a creator's manga
 * Original stays in manga mode instead of being lumped in with novels.
 */

import { matchesMode, type ContentMode } from '@/features/catalog/CatalogRef.ts';
import type { LibraryEntry } from '@/features/library/services/UserLibrary.ts';

export interface LibraryPartition {
    /** Engine catalog ids, for the GraphQL hydration query. */
    engineIds: number[];
    /** Books, audiobooks and Originals, renderable straight from the row. */
    others: LibraryEntry[];
}

export function partitionLibraryByMode(entries: readonly LibraryEntry[], mode: ContentMode): LibraryPartition {
    const inMode = entries.filter((entry) => matchesMode(entry.ref, mode));

    return {
        engineIds: inMode.filter((entry) => entry.mangaId != null).map((entry) => entry.mangaId as number),
        others: inMode.filter((entry) => entry.mangaId == null),
    };
}
