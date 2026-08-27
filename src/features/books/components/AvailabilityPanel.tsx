/*
 * Copyright (C) Contributors to the Suwayomi project
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */

import Stack from '@mui/material/Stack';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import ButtonBase from '@mui/material/ButtonBase';
import LocalLibraryIcon from '@mui/icons-material/LocalLibrary';
import StorefrontIcon from '@mui/icons-material/Storefront';
import InfoOutlinedIcon from '@mui/icons-material/InfoOutlined';
import OpenInNewIcon from '@mui/icons-material/OpenInNew';
import { type ReactNode, useEffect, useState } from 'react';
import {
    type AvailabilityKind,
    type AvailabilityOption,
    availabilityOptions,
    withLibbyLink,
} from '@/features/books/Availability.ts';
import { fetchLibraryAvailability } from '@/features/books/BooksApi.ts';
import type { BookEntry } from '@/features/books/Books.ts';

const KIND_ICON: Record<AvailabilityKind, ReactNode> = {
    borrow: <LocalLibraryIcon fontSize="small" />,
    buy: <StorefrontIcon fontSize="small" />,
    info: <InfoOutlinedIcon fontSize="small" />,
};

const GROUPS: { kind: AvailabilityKind; heading: string }[] = [
    { kind: 'borrow', heading: 'Borrow' },
    { kind: 'buy', heading: 'Buy' },
    { kind: 'info', heading: 'Details' },
];

const OptionLink = ({ option, emphasized }: { option: AvailabilityOption; emphasized: boolean }) => (
    <ButtonBase
        component="a"
        href={option.url}
        target="_blank"
        rel="noopener noreferrer"
        // The icon alone would not announce that the link leaves the app.
        aria-label={`${option.label} (opens in a new tab)`}
        sx={{
            width: '100%',
            gap: 1.5,
            p: 1.5,
            borderRadius: 2,
            justifyContent: 'flex-start',
            textAlign: 'left',
            border: '1px solid',
            borderColor: emphasized ? 'primary.main' : 'divider',
            backgroundColor: emphasized ? 'action.selected' : 'transparent',
            transition: 'background-color 150ms, border-color 150ms',
            '&:hover': { backgroundColor: 'action.hover' },
        }}
    >
        <Box sx={{ display: 'flex', color: emphasized ? 'primary.main' : 'text.secondary' }}>
            {KIND_ICON[option.kind]}
        </Box>
        <Stack sx={{ flex: 1, minWidth: 0 }}>
            <Typography sx={{ fontWeight: emphasized ? 700 : 600, lineHeight: 1.3 }}>{option.label}</Typography>
            <Typography variant="caption" color="text.secondary">
                {option.detail}
            </Typography>
        </Stack>
        <OpenInNewIcon fontSize="small" sx={{ color: 'text.disabled' }} />
    </ButtonBase>
);

/**
 * Rendered only for titles the read gate refuses. A reader who searched for a
 * commercial book wants the book, so the dead end becomes a route to the
 * licensed copies that do exist.
 */
export const AvailabilityPanel = ({ entry }: { entry: BookEntry }) => {
    const [shareUrl, setShareUrl] = useState<string | null>(null);
    const gated = !entry.readGate.allowed;

    useEffect(() => {
        if (!gated) return undefined;

        let active = true;
        setShareUrl(null);
        fetchLibraryAvailability(entry).then((found) => {
            if (active) setShareUrl(found);
        });
        return () => {
            active = false;
        };
    }, [entry, gated]);

    const options = withLibbyLink(availabilityOptions(entry), shareUrl);
    if (options.length === 0) {
        return null;
    }

    const [primary] = options;

    return (
        <Stack sx={{ gap: 2 }}>
            <Stack sx={{ gap: 0.5 }}>
                <Typography variant="h6" sx={{ fontWeight: 800 }}>
                    Where to get it
                </Typography>
                <Typography variant="body2" color="text.secondary">
                    Nexus indexes this title but does not host it. These are the licensed ways to read it — borrowing is
                    free with a library card.
                </Typography>
            </Stack>

            {GROUPS.map(({ kind, heading }) => {
                const inGroup = options.filter((option) => option.kind === kind);
                if (inGroup.length === 0) {
                    return null;
                }

                return (
                    <Stack key={kind} sx={{ gap: 1 }}>
                        <Typography
                            variant="overline"
                            color="text.secondary"
                            sx={{ letterSpacing: '0.08em', lineHeight: 1 }}
                        >
                            {heading}
                        </Typography>
                        {inGroup.map((option) => (
                            <OptionLink key={option.id} option={option} emphasized={option.id === primary.id} />
                        ))}
                    </Stack>
                );
            })}
        </Stack>
    );
};
