/*
 * Copyright (C) Contributors to the Suwayomi project
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */

import { useEffect, useState } from 'react';
import { Link as RouterLink, useParams, useSearchParams } from 'react-router-dom';
import Box from '@mui/material/Box';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import Button from '@mui/material/Button';
import Chip from '@mui/material/Chip';
import IconButton from '@mui/material/IconButton';
import MenuBookIcon from '@mui/icons-material/MenuBook';
import OpenInNewIcon from '@mui/icons-material/OpenInNew';
import FavoriteIcon from '@mui/icons-material/Favorite';
import FavoriteBorderIcon from '@mui/icons-material/FavoriteBorder';
import { LoadingPlaceholder } from '@/base/components/feedback/LoadingPlaceholder.tsx';
import { EmptyViewAbsoluteCentered } from '@/base/components/feedback/EmptyViewAbsoluteCentered.tsx';
import { type BookEntry, bookEntryToRef, linkOutLabel } from '@/features/books/Books.ts';
import { fetchBookEntry } from '@/features/books/BooksApi.ts';
import { readerRouteFor } from '@/features/catalog/ReaderRoute.ts';
import type { SourceKind } from '@/features/catalog/CatalogRef.ts';
import { useUserLibraryStore } from '@/features/library/services/UserLibrary.ts';
import { makeToast } from '@/base/utils/Toast.ts';

const SOURCE_LABELS: Partial<Record<SourceKind, string>> = {
    openlibrary: 'Open Library',
    gutenberg: 'Project Gutenberg',
    standardebooks: 'Standard Ebooks',
    librivox: 'LibriVox',
    opds: 'Your catalog',
};

const runtimeLabel = (seconds: number): string => {
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.round((seconds % 3600) / 60);
    return hours ? `${hours} h ${minutes} min` : `${minutes} min`;
};

export function BookDetail() {
    const { sourceKind = '' } = useParams<{ sourceKind: string }>();
    const [searchParams] = useSearchParams();
    const externalId = searchParams.get('id') ?? '';

    const [entry, setEntry] = useState<BookEntry | null>(null);
    const [loading, setLoading] = useState(true);
    const [failed, setFailed] = useState(false);

    const { hasRef, addRef, removeRef } = useUserLibraryStore();
    const inLibrary = entry ? hasRef(bookEntryToRef(entry)) : false;

    useEffect(() => {
        let cancelled = false;

        const load = async () => {
            setLoading(true);
            setFailed(false);
            try {
                const found = await fetchBookEntry(sourceKind as SourceKind, externalId);
                if (!cancelled) setEntry(found);
            } catch {
                if (!cancelled) setFailed(true);
            } finally {
                if (!cancelled) setLoading(false);
            }
        };

        load();
        return () => {
            cancelled = true;
        };
    }, [sourceKind, externalId]);

    if (loading) return <LoadingPlaceholder />;

    if (failed) {
        return <EmptyViewAbsoluteCentered message="This source is temporarily unavailable. Try again shortly." />;
    }
    if (!entry) {
        return <EmptyViewAbsoluteCentered message="This title is no longer listed by its source." />;
    }

    const ref = bookEntryToRef(entry);
    const readerRoute = entry.readGate.allowed ? readerRouteFor(ref, {}) : null;

    const toggleLibrary = async () => {
        try {
            if (inLibrary) {
                await removeRef(ref);
            } else {
                await addRef(ref, { title: entry.title, thumbnailUrl: entry.coverUrl });
            }
        } catch {
            makeToast('Could not update your library. Please try again.', 'error');
        }
    };

    return (
        <Stack sx={{ maxWidth: 900, mx: 'auto', p: { xs: 2, sm: 3 }, gap: 3 }}>
            <Stack sx={{ flexDirection: { xs: 'column', sm: 'row' }, gap: 3 }}>
                <Box
                    sx={{
                        width: { xs: 160, sm: 200 },
                        aspectRatio: '2 / 3',
                        borderRadius: 2,
                        overflow: 'hidden',
                        flexShrink: 0,
                        alignSelf: { xs: 'center', sm: 'flex-start' },
                        backgroundColor: 'action.hover',
                    }}
                >
                    {entry.coverUrl && (
                        <Box
                            component="img"
                            src={entry.coverUrl}
                            alt=""
                            loading="lazy"
                            sx={{ width: '100%', height: '100%', objectFit: 'cover' }}
                        />
                    )}
                </Box>

                <Stack sx={{ gap: 1.5, flex: 1, minWidth: 0 }}>
                    <Typography variant="h5" sx={{ fontWeight: 800 }}>
                        {entry.title}
                    </Typography>
                    {entry.authors.length > 0 && (
                        <Typography color="text.secondary">{entry.authors.join(', ')}</Typography>
                    )}

                    <Stack sx={{ flexDirection: 'row', gap: 1, flexWrap: 'wrap' }}>
                        <Chip size="small" label={SOURCE_LABELS[entry.sourceKind] ?? entry.sourceKind} />
                        {entry.publishedYear && <Chip size="small" variant="outlined" label={entry.publishedYear} />}
                        {entry.runtimeSeconds && (
                            <Chip size="small" variant="outlined" label={runtimeLabel(entry.runtimeSeconds)} />
                        )}
                        {entry.language && (
                            <Chip size="small" variant="outlined" label={entry.language.toUpperCase()} />
                        )}
                    </Stack>

                    <Stack sx={{ flexDirection: 'row', gap: 1, alignItems: 'center', flexWrap: 'wrap' }}>
                        {readerRoute ? (
                            <Button
                                component={RouterLink}
                                to={readerRoute}
                                variant="contained"
                                startIcon={<MenuBookIcon />}
                                sx={{ borderRadius: '50px', textTransform: 'none', fontWeight: 700 }}
                            >
                                Read now
                            </Button>
                        ) : (
                            entry.links.info && (
                                <Button
                                    variant="contained"
                                    endIcon={<OpenInNewIcon />}
                                    href={entry.links.info}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    sx={{ borderRadius: '50px', textTransform: 'none', fontWeight: 700 }}
                                >
                                    {linkOutLabel(entry.readGate.reason)}
                                </Button>
                            )
                        )}
                        <IconButton
                            onClick={toggleLibrary}
                            aria-label={inLibrary ? 'Remove from library' : 'Add to library'}
                        >
                            {inLibrary ? <FavoriteIcon color="primary" /> : <FavoriteBorderIcon />}
                        </IconButton>
                    </Stack>

                    {!readerRoute && (
                        <Typography variant="caption" color="text.secondary">
                            Nexus indexes this title but does not host it. Read it through your library or a retailer.
                        </Typography>
                    )}
                </Stack>
            </Stack>

            {entry.description && (
                <Typography color="text.secondary" sx={{ whiteSpace: 'pre-wrap' }}>
                    {entry.description}
                </Typography>
            )}
        </Stack>
    );
}
