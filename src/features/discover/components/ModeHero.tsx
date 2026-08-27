/*
 * Copyright (C) Contributors to the Suwayomi project
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */

import { Link } from 'react-router-dom';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { AppRoutes } from '@/base/AppRoute.constants.ts';
import type { ContentMode } from '@/features/catalog/CatalogRef.ts';

/**
 * The per-mode banner at the top of Discover.
 *
 * Each mode gets its own headline and call to action, so switching modes
 * visibly changes what the app is for rather than only reordering rails.
 */

interface Hero {
    eyebrow: string;
    headline: string;
    body: string;
    cta: { label: string; to: string };
}

const HEROES: Record<ContentMode, Hero> = {
    all: {
        eyebrow: 'Everything',
        headline: 'Manga, books, and audiobooks in one library',
        body: 'Your reading, your progress, and your streak follow you across every format.',
        cta: { label: 'Browse the catalog', to: AppRoutes.browse.path() },
    },
    manga: {
        eyebrow: 'Manga',
        headline: 'Every series you follow, always current',
        body: 'Follow a series once and pick up exactly where you left off on any device.',
        cta: { label: 'Browse manga sources', to: AppRoutes.browse.path() },
    },
    books: {
        eyebrow: 'Books',
        headline: 'Thousands of books, free to read right here',
        body: 'Public-domain classics open in the reader. Everything else links out to a library or retailer.',
        cta: { label: 'Explore books', to: AppRoutes.books.path() },
    },
    novels: {
        eyebrow: 'Novels',
        headline: 'Long-form stories, chapter by chapter',
        body: 'Web novels and Creator Originals, with reflowable text and your own typography.',
        cta: { label: 'Explore Originals', to: AppRoutes.originals.path },
    },
};

export const ModeHero = ({ mode }: { mode: ContentMode }) => {
    const hero = HEROES[mode];

    return (
        <Box
            sx={{
                position: 'relative',
                overflow: 'hidden',
                borderRadius: 3,
                p: { xs: 2, sm: 3 },
                mb: 3,
                mx: 0.5,
                color: 'common.white',
                background: (theme) =>
                    `linear-gradient(135deg, ${theme.palette.primary.dark}, ${theme.palette.secondary.dark})`,
            }}
        >
            <Stack sx={{ gap: 1, maxWidth: 640 }}>
                <Typography
                    variant="overline"
                    sx={{ fontWeight: 800, letterSpacing: 1.5, opacity: 0.85, lineHeight: 1.4 }}
                >
                    {hero.eyebrow}
                </Typography>
                <Typography variant="h5" sx={{ fontWeight: 900, lineHeight: 1.15 }}>
                    {hero.headline}
                </Typography>
                <Typography variant="body2" sx={{ opacity: 0.9 }}>
                    {hero.body}
                </Typography>
                <Box>
                    <Button
                        component={Link}
                        to={hero.cta.to}
                        variant="contained"
                        color="inherit"
                        sx={{
                            mt: 1,
                            borderRadius: '50px',
                            textTransform: 'none',
                            fontWeight: 800,
                            color: 'text.primary',
                            backgroundColor: 'common.white',
                        }}
                    >
                        {hero.cta.label}
                    </Button>
                </Box>
            </Stack>
        </Box>
    );
};
