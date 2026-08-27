/*
 * Copyright (C) Contributors to the Suwayomi project
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */

import { Navigate, useParams, useSearchParams } from 'react-router-dom';
import { TextReader } from '@/features/reader-text/screens/TextReader.tsx';
import { EmptyViewAbsoluteCentered } from '@/base/components/feedback/EmptyViewAbsoluteCentered.tsx';
import { SOURCE_KINDS, type SourceKind } from '@/features/catalog/CatalogRef.ts';
import { AppRoutes } from '@/base/AppRoute.constants.ts';

/**
 * Reader dispatch for the `/books/read` route family.
 *
 * The format determines the reader, and the format is a property of the source,
 * not of the URL — so this decides rather than the caller. An audiobook has no
 * player yet, and rather than opening a reader that cannot play it we send the
 * user to the detail page, which offers the source's own link.
 *
 * `ReaderRoute.ts` holds the inverse mapping (ref to path) and is the pure,
 * tested half of this dispatch.
 */

const AUDIO_SOURCES: readonly SourceKind[] = ['librivox'];

export function ContentReader() {
    const { sourceKind = '' } = useParams<{ sourceKind: string }>();
    const [searchParams] = useSearchParams();
    const externalId = searchParams.get('id') ?? '';

    if (!SOURCE_KINDS.includes(sourceKind as SourceKind) || !externalId) {
        return <EmptyViewAbsoluteCentered message="That link is not a valid book address." />;
    }

    if (AUDIO_SOURCES.includes(sourceKind as SourceKind)) {
        return <Navigate to={AppRoutes.bookDetail.path(sourceKind, externalId)} replace />;
    }

    return <TextReader />;
}
