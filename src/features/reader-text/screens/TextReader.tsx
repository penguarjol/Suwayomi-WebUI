/*
 * Copyright (C) Contributors to the Suwayomi project
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import Box from '@mui/material/Box';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import IconButton from '@mui/material/IconButton';
import Button from '@mui/material/Button';
import LinearProgress from '@mui/material/LinearProgress';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import TuneIcon from '@mui/icons-material/Tune';
import OpenInNewIcon from '@mui/icons-material/OpenInNew';
import { LoadingPlaceholder } from '@/base/components/feedback/LoadingPlaceholder.tsx';
import { EmptyViewAbsoluteCentered } from '@/base/components/feedback/EmptyViewAbsoluteCentered.tsx';
import { TextReaderView, type TextReaderControls } from '@/features/reader-text/components/TextReaderView.tsx';
import { TextSettingsSheet } from '@/features/reader-text/components/TextSettingsSheet.tsx';
import {
    type TextReaderSettings,
    normalizeTextSettings,
    parseTextSettings,
    textThemePalette,
} from '@/features/reader-text/TextReaderSettings.ts';
import {
    type TextPosition,
    formatTextProgress,
    shouldPersistTextPosition,
    toTextPosition,
} from '@/features/reader-text/TextProgress.ts';
import { type BookEntry, bookEntryToRef, bookFilePath, linkOutLabel } from '@/features/books/Books.ts';
import { fetchBookEntry, fetchBookFile } from '@/features/books/BooksApi.ts';
import { wholeWorkProgressRef } from '@/features/catalog/ContentProgress.ts';
import type { SourceKind } from '@/features/catalog/CatalogRef.ts';
import { getContentProgress, writeContentProgress } from '@/features/library/services/UserProgress.ts';

const SETTINGS_KEY = 'nexus.reader.text.settings';

/** Invisible full-height buttons; the label stays available to assistive tech. */
const tapZoneSx = {
    all: 'unset',
    cursor: 'pointer',
    height: '100%',
    '& > span': {
        position: 'absolute',
        width: 1,
        height: 1,
        overflow: 'hidden',
        clip: 'rect(0 0 0 0)',
        whiteSpace: 'nowrap',
    },
} as const;

const readStoredSettings = (): TextReaderSettings => {
    try {
        return parseTextSettings(localStorage.getItem(SETTINGS_KEY));
    } catch {
        return parseTextSettings(null);
    }
};

interface LoadedBook {
    entry: BookEntry;
    file: Blob;
    initialLocator: string | null;
}

/**
 * The reader for reflowable text.
 *
 * Kept separate from the manga reader rather than generalized into it: that
 * reader is built on page images and spread/double-page logic that is
 * meaningless here. The shared parts (progress writes, the streak touch) are
 * shared through `UserProgress`, not through the view.
 *
 * The read gate is the server's decision. This screen renders whatever
 * `readGate` says and never fetches bytes for a gated entry, so a UI bug cannot
 * turn into unlicensed distribution.
 */
export function TextReader() {
    const { sourceKind = '' } = useParams<{ sourceKind: string }>();
    const [searchParams] = useSearchParams();
    const externalId = searchParams.get('id') ?? '';
    const navigate = useNavigate();

    const [book, setBook] = useState<LoadedBook | null>(null);
    const [gatedEntry, setGatedEntry] = useState<BookEntry | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [loading, setLoading] = useState(true);
    const [settings, setSettings] = useState<TextReaderSettings>(readStoredSettings);
    const [settingsOpen, setSettingsOpen] = useState(false);
    const [chromeVisible, setChromeVisible] = useState(true);
    const [position, setPosition] = useState<TextPosition | null>(null);

    const controlsRef = useRef<TextReaderControls | null>(null);
    const persistedRef = useRef<TextPosition | null>(null);

    const progressRef = useMemo(() => (book ? wholeWorkProgressRef(bookEntryToRef(book.entry)) : null), [book]);

    useEffect(() => {
        let cancelled = false;

        const load = async () => {
            setLoading(true);
            setError(null);
            setBook(null);
            setGatedEntry(null);

            if (!sourceKind || !externalId) {
                setError('missing');
                setLoading(false);
                return;
            }

            try {
                const entry = await fetchBookEntry(sourceKind as SourceKind, externalId);
                if (cancelled) return;

                if (!entry) {
                    setError('not_found');
                    return;
                }

                const path = bookFilePath(entry);
                if (!path) {
                    setGatedEntry(entry);
                    return;
                }

                const [file, stored] = await Promise.all([
                    fetchBookFile(path),
                    getContentProgress(wholeWorkProgressRef(bookEntryToRef(entry))),
                ]);
                if (cancelled) return;

                persistedRef.current = null;
                setBook({ entry, file, initialLocator: stored?.locator ?? null });
            } catch {
                if (!cancelled) setError('unavailable');
            } finally {
                if (!cancelled) setLoading(false);
            }
        };

        load();
        return () => {
            cancelled = true;
        };
    }, [sourceKind, externalId]);

    const updateSettings = useCallback((patch: Partial<TextReaderSettings>) => {
        setSettings((current) => {
            const next = normalizeTextSettings({ ...current, ...patch });
            try {
                localStorage.setItem(SETTINGS_KEY, JSON.stringify(next));
            } catch {
                // Private-mode storage denial must not break reading.
            }
            return next;
        });
    }, []);

    const onRelocate = useCallback(
        (detail: Parameters<typeof toTextPosition>[0]) => {
            const next = toTextPosition(detail);
            setPosition(next);

            if (!progressRef || !shouldPersistTextPosition(persistedRef.current, next)) {
                return;
            }
            persistedRef.current = next;
            // Fire-and-forget: a failed progress write must not interrupt reading.
            writeContentProgress(progressRef, {
                page: next.page,
                locator: next.locator,
                isRead: next.isRead,
            }).catch(() => {});
        },
        [progressRef],
    );

    useEffect(() => {
        const onKey = (event: KeyboardEvent) => {
            if (event.key === 'ArrowRight' || event.key === 'PageDown') controlsRef.current?.next();
            if (event.key === 'ArrowLeft' || event.key === 'PageUp') controlsRef.current?.prev();
            if (event.key === 'Escape') setChromeVisible(true);
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, []);

    const palette = textThemePalette(settings.theme);

    if (loading) return <LoadingPlaceholder />;

    if (gatedEntry) {
        return (
            <Stack sx={{ alignItems: 'center', textAlign: 'center', gap: 2, p: 4, maxWidth: 420, mx: 'auto', mt: 6 }}>
                <Typography variant="h6" sx={{ fontWeight: 800 }}>
                    {gatedEntry.title}
                </Typography>
                <Typography variant="body2" color="text.secondary">
                    {linkOutLabel(gatedEntry.readGate.reason)}
                </Typography>
                {gatedEntry.links.info && (
                    <Button
                        variant="contained"
                        endIcon={<OpenInNewIcon />}
                        href={gatedEntry.links.info}
                        target="_blank"
                        rel="noopener noreferrer"
                        sx={{ borderRadius: '50px', textTransform: 'none', fontWeight: 700 }}
                    >
                        View details
                    </Button>
                )}
                <Button onClick={() => navigate(-1)} sx={{ textTransform: 'none' }}>
                    Go back
                </Button>
            </Stack>
        );
    }

    if (error || !book) {
        const message =
            error === 'not_found'
                ? 'This title is no longer listed by its source.'
                : 'Could not open this book. The source may be temporarily unavailable.';
        return <EmptyViewAbsoluteCentered message={message} />;
    }

    return (
        <Box sx={{ position: 'fixed', inset: 0, backgroundColor: palette.background }}>
            <TextReaderView
                file={book.file}
                settings={settings}
                initialLocator={book.initialLocator}
                onRelocate={onRelocate}
                onReady={(controls) => {
                    controlsRef.current = controls;
                }}
                onError={() => setError('unavailable')}
            />

            {/*
             * Tap zones: page turns on the edges, chrome toggle in the middle.
             * Paginated only — in scrolled flow this overlay would swallow the
             * scroll gesture. Real buttons, so they are keyboard- and
             * screen-reader-reachable rather than click-only divs.
             */}
            {settings.flow === 'paginated' && (
                <Box sx={{ position: 'absolute', inset: 0, display: 'grid', gridTemplateColumns: '1fr 1.4fr 1fr' }}>
                    <Box component="button" type="button" sx={tapZoneSx} onClick={() => controlsRef.current?.prev()}>
                        <span>Previous page</span>
                    </Box>
                    <Box
                        component="button"
                        type="button"
                        sx={tapZoneSx}
                        onClick={() => setChromeVisible((visible) => !visible)}
                    >
                        <span>Toggle reader controls</span>
                    </Box>
                    <Box component="button" type="button" sx={tapZoneSx} onClick={() => controlsRef.current?.next()}>
                        <span>Next page</span>
                    </Box>
                </Box>
            )}

            <Stack
                sx={{
                    position: 'absolute',
                    top: 0,
                    left: 0,
                    right: 0,
                    p: 1,
                    pt: 'calc(8px + env(safe-area-inset-top))',
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 1,
                    backdropFilter: 'blur(12px)',
                    backgroundColor: 'rgba(0,0,0,0.35)',
                    color: '#fff',
                    opacity: chromeVisible ? 1 : 0,
                    pointerEvents: chromeVisible ? 'auto' : 'none',
                    '@media (prefers-reduced-motion: no-preference)': { transition: 'opacity 180ms ease' },
                }}
            >
                <IconButton onClick={() => navigate(-1)} aria-label="Back" sx={{ color: 'inherit' }}>
                    <ArrowBackIcon />
                </IconButton>
                <Typography noWrap sx={{ flex: 1, fontWeight: 700, fontSize: '0.95rem' }}>
                    {book.entry.title}
                </Typography>
                <IconButton
                    onClick={() => setSettingsOpen(true)}
                    aria-label="Reader settings"
                    sx={{ color: 'inherit' }}
                >
                    <TuneIcon />
                </IconButton>
            </Stack>

            <Stack
                sx={{
                    position: 'absolute',
                    bottom: 0,
                    left: 0,
                    right: 0,
                    px: 2,
                    pb: 'calc(8px + env(safe-area-inset-bottom))',
                    gap: 0.5,
                    color: '#fff',
                    backdropFilter: 'blur(12px)',
                    backgroundColor: 'rgba(0,0,0,0.35)',
                    opacity: chromeVisible ? 1 : 0,
                    pointerEvents: 'none',
                    '@media (prefers-reduced-motion: no-preference)': { transition: 'opacity 180ms ease' },
                }}
            >
                <LinearProgress
                    variant="determinate"
                    value={position?.percent ?? 0}
                    sx={{ borderRadius: 4, height: 4 }}
                />
                <Typography variant="caption" sx={{ pb: 0.5 }}>
                    {position ? formatTextProgress(position) : '—'}
                </Typography>
            </Stack>

            <TextSettingsSheet
                open={settingsOpen}
                settings={settings}
                onChange={updateSettings}
                onClose={() => setSettingsOpen(false)}
            />
        </Box>
    );
}
