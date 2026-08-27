/*
 * Copyright (C) Contributors to the Suwayomi project
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */

import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Chip from '@mui/material/Chip';
import CircularProgress from '@mui/material/CircularProgress';
import InputAdornment from '@mui/material/InputAdornment';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import SearchIcon from '@mui/icons-material/Search';
import AutoStoriesIcon from '@mui/icons-material/AutoStories';
import HeadphonesIcon from '@mui/icons-material/Headphones';
import MenuBookIcon from '@mui/icons-material/MenuBook';
import { useAppTitle } from '@/features/navigation-bar/hooks/useAppTitle.ts';
import { Rail } from '@/features/catalog/components/Rail.tsx';
import { EntityCard } from '@/features/catalog/components/EntityCard.tsx';
import { detailRouteFor } from '@/features/catalog/ReaderRoute.ts';
import { BookRail, bookMeta } from '@/features/books/components/BookRail.tsx';
import { type BookEntry, bookEntryToRef, groupBySource } from '@/features/books/Books.ts';
import { popularBooks, searchBooks } from '@/features/books/BooksApi.ts';
import type { SourceKind } from '@/features/catalog/CatalogRef.ts';

/**
 * Books landing page: curated free shelves until the reader searches.
 *
 * Search spans every source including Open Library, whose index reaches far
 * beyond what we may render — those results are honest metadata cards with a
 * link out, never a promise of full text (ADR-0013).
 */

const SOURCE_NAMES: Partial<Record<SourceKind, string>> = {
    gutenberg: 'Project Gutenberg',
    standardebooks: 'Standard Ebooks',
    librivox: 'LibriVox audiobooks',
    openlibrary: 'Open Library',
    opds: 'Your own library',
};

const sourceLabel = (kind: SourceKind): string => SOURCE_NAMES[kind] ?? kind;

const SearchResults = ({ query }: { query: string }) => {
    const [entries, setEntries] = useState<BookEntry[]>([]);
    const [failures, setFailures] = useState<{ sourceKind: string; error: string }[]>([]);
    const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading');

    useEffect(() => {
        let active = true;
        setState('loading');
        searchBooks({ query })
            .then((response) => {
                if (!active) return;
                setEntries(response.entries);
                setFailures(response.failures);
                setState('ready');
            })
            .catch(() => {
                if (active) setState('failed');
            });
        return () => {
            active = false;
        };
    }, [query]);

    const groups = useMemo(() => groupBySource(entries), [entries]);

    if (state === 'loading') {
        return (
            <Stack sx={{ alignItems: 'center', py: 6 }}>
                <CircularProgress />
            </Stack>
        );
    }

    if (state === 'failed') {
        return <Alert severity="error">Book search is unavailable right now. Try again shortly.</Alert>;
    }

    return (
        <>
            {failures.length > 0 && (
                <Alert severity="warning" sx={{ mb: 2 }}>
                    {failures.map((failure) => sourceLabel(failure.sourceKind as SourceKind)).join(', ')} did not
                    respond, so these results are incomplete.
                </Alert>
            )}

            {groups.length === 0 && (
                <Typography color="text.secondary" sx={{ px: 0.5 }}>
                    Nothing matched “{query}”. Try an author, or a shorter title.
                </Typography>
            )}

            {groups.map((group) => (
                <Rail key={group.sourceKind} title={sourceLabel(group.sourceKind)}>
                    {group.entries.map((entry) => (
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
            ))}
        </>
    );
};

const SUGGESTIONS = ['Jane Austen', 'Sherlock Holmes', 'Dracula', 'The Great Gatsby', 'Moby Dick'];

export function Books() {
    useAppTitle('Books');
    const [params, setParams] = useSearchParams();
    const query = params.get('q') ?? '';
    const [draft, setDraft] = useState(query);

    useEffect(() => setDraft(query), [query]);

    const submit = (value: string) => {
        const trimmed = value.trim();
        setParams(trimmed ? { q: trimmed } : {}, { replace: true });
    };

    return (
        <Box sx={{ p: { xs: 1.5, sm: 2 }, maxWidth: 1100, mx: 'auto' }}>
            <Typography variant="h5" sx={{ fontWeight: 900, mb: 2, px: 0.5 }}>
                Books
            </Typography>

            <Box
                component="form"
                onSubmit={(event) => {
                    event.preventDefault();
                    submit(draft);
                }}
                sx={{ mb: 2, px: 0.5 }}
            >
                <TextField
                    fullWidth
                    size="small"
                    value={draft}
                    onChange={(event) => setDraft(event.target.value)}
                    placeholder="Search books and audiobooks"
                    InputProps={{
                        inputProps: { 'aria-label': 'Search books and audiobooks' },
                        startAdornment: (
                            <InputAdornment position="start">
                                <SearchIcon fontSize="small" />
                            </InputAdornment>
                        ),
                        sx: { borderRadius: '50px' },
                    }}
                />
            </Box>

            {query ? (
                <SearchResults query={query} />
            ) : (
                <>
                    <Stack sx={{ flexDirection: 'row', gap: 1, flexWrap: 'wrap', mb: 3, px: 0.5 }}>
                        {SUGGESTIONS.map((suggestion) => (
                            <Chip
                                key={suggestion}
                                label={suggestion}
                                onClick={() => submit(suggestion)}
                                sx={{ fontWeight: 600 }}
                            />
                        ))}
                    </Stack>

                    <BookRail
                        title="Most downloaded, free to read"
                        icon={<MenuBookIcon color="primary" fontSize="small" />}
                        load={async () => (await popularBooks({ sourceKinds: ['gutenberg'] })).entries}
                    />
                    <BookRail
                        title="Beautifully typeset classics"
                        icon={<AutoStoriesIcon color="primary" fontSize="small" />}
                        load={async () => (await popularBooks({ sourceKinds: ['standardebooks'] })).entries}
                    />
                    <BookRail
                        title="Free audiobooks"
                        icon={<HeadphonesIcon color="primary" fontSize="small" />}
                        load={async () => (await popularBooks({ sourceKinds: ['librivox'] })).entries}
                    />

                    <Typography variant="caption" color="text.secondary" sx={{ display: 'block', px: 0.5, mt: 1 }}>
                        These shelves are public-domain titles you can read here. Search also covers Open Library, where
                        most titles link out to a library or retailer.
                    </Typography>
                </>
            )}
        </Box>
    );
}
