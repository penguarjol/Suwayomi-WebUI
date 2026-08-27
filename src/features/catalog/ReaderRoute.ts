/*
 * Copyright (C) Contributors to the Suwayomi project
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */

/**
 * Reader dispatch: given a catalog ref, which reader opens it and where.
 *
 * Every format ends up in one of three readers (manga images, Originals images,
 * reflowable text) reached by three unrelated URL shapes. Concentrating that
 * here means a library card, a search result, and a continue-reading rail all
 * link correctly without each knowing the format rules.
 */

import { AppRoutes } from '@/base/AppRoute.constants.ts';
import { type CatalogRef, isTextFormat } from '@/features/catalog/CatalogRef.ts';

export type ReaderKind = 'image' | 'text' | 'unsupported';

export function readerKindFor(ref: Pick<CatalogRef, 'contentType'>): ReaderKind {
    if (isTextFormat(ref.contentType)) {
        return 'text';
    }
    if (ref.contentType === 'manga' || ref.contentType === 'comic') {
        return 'image';
    }
    // Audiobooks have no player yet, and `other` is by definition unknown.
    return 'unsupported';
}

export interface ReaderTarget {
    /** Engine chapters are addressed by their position in the source order. */
    chapterSourceOrder?: number;
    /** Originals chapters are addressed by uuid. */
    chapterId?: string;
}

/**
 * @returns the reader path, or null when this ref cannot be opened directly
 *          (an unsupported format, or a chaptered work with no chapter chosen)
 */
export function readerRouteFor(ref: CatalogRef, target: ReaderTarget): string | null {
    if (ref.sourceKind === 'original') {
        return target.chapterId ? AppRoutes.originalReader.path(target.chapterId) : null;
    }

    if (readerKindFor(ref) === 'text') {
        return AppRoutes.bookReader.path(ref.sourceKind, ref.externalId);
    }

    if (readerKindFor(ref) === 'image' && target.chapterSourceOrder != null) {
        return AppRoutes.reader.path(Number(ref.externalId), target.chapterSourceOrder);
    }

    return null;
}

/** Where a card links when tapped. Every ref has a detail page. */
export function detailRouteFor(ref: CatalogRef): string {
    if (ref.sourceKind === 'original') {
        return AppRoutes.originalWork.path(ref.externalId);
    }
    if (ref.sourceKind === 'engine') {
        return AppRoutes.manga.path(Number(ref.externalId));
    }
    return AppRoutes.bookDetail.path(ref.sourceKind, ref.externalId);
}
