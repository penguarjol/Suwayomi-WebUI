/*
 * Copyright (C) Contributors to the Suwayomi project
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */

import { useState } from 'react';
import { Link } from 'react-router-dom';
import Button from '@mui/material/Button';
import IconButton from '@mui/material/IconButton';
import Stack from '@mui/material/Stack';
import Tooltip from '@mui/material/Tooltip';
import CloseIcon from '@mui/icons-material/Close';
import ExploreIcon from '@mui/icons-material/Explore';
import { AppRoutes } from '@/base/AppRoute.constants.ts';
import { BookRail } from '@/features/books/components/BookRail.tsx';
import { MangaRail } from '@/features/library/components/MangaRail.tsx';
import { popularBooks } from '@/features/books/BooksApi.ts';
import { getTrendingWindowRanks } from '@/features/discover/Discover.ts';
import { isDismissed, dismiss } from '@/features/discover/CrossFormat.ts';
import type { ContentMode } from '@/features/catalog/CatalogRef.ts';

/**
 * The one place a mode is allowed to show another format.
 *
 * This is the anti-spam guarantee from ADR-0013: rails never mix formats, and
 * exactly one clearly labelled, dismissible rail offers what the current mode
 * excludes. Dismissal is permanent, per mode.
 */

export const AlsoOnNexus = ({ mode }: { mode: ContentMode }) => {
    const [hidden, setHidden] = useState(() => isDismissed(mode));

    // In "Everything" nothing is cross-format, so the rail has no meaning.
    if (mode === 'all' || hidden) {
        return null;
    }

    const close = (
        <Stack sx={{ flexDirection: 'row', alignItems: 'center' }}>
            <Button
                component={Link}
                to={mode === 'manga' ? AppRoutes.books.path() : AppRoutes.browse.path()}
                size="small"
                startIcon={<ExploreIcon fontSize="small" />}
                sx={{ textTransform: 'none' }}
            >
                See all
            </Button>
            <Tooltip title="Hide this. It will not come back.">
                <IconButton
                    size="small"
                    aria-label="Hide the other-formats shelf"
                    onClick={() => {
                        dismiss(mode);
                        setHidden(true);
                    }}
                >
                    <CloseIcon fontSize="small" />
                </IconButton>
            </Tooltip>
        </Stack>
    );

    if (mode === 'manga') {
        return (
            <BookRail
                title="Also on Nexus: free books"
                action={close}
                limit={12}
                load={async () => (await popularBooks({ sourceKinds: ['gutenberg'] })).entries}
            />
        );
    }

    return (
        <MangaRail
            title="Also on Nexus: trending manga"
            action={close}
            loadRanks={() => getTrendingWindowRanks('week', 12)}
            rankLabel="week"
        />
    );
};
