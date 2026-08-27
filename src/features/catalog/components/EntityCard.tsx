/*
 * Copyright (C) Contributors to the Suwayomi project
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */

import Box from '@mui/material/Box';
import Chip from '@mui/material/Chip';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { Link } from 'react-router-dom';
import { ReactNode } from 'react';
import { ContentType } from '@/features/catalog/CatalogRef.ts';

export const ENTITY_CARD_WIDTH = 120;

/**
 * One catalog entity, rendered identically whatever its format. This is the
 * mechanism behind "the same experience for every resource": manga, Originals,
 * books and audiobooks all render through this card, with format-specific
 * information confined to `meta` and the badge.
 */
export interface EntityCardProps {
    title: string;
    to: string;
    coverUrl?: string | null;
    /** Format-specific detail: chapter count, page count, runtime. */
    meta?: string | null;
    /** Shown only when a rail can contain more than one format. */
    contentType?: ContentType;
    showFormatBadge?: boolean;
    /** Rendered over the cover, e.g. an unread-count or Fast Pass marker. */
    overlay?: ReactNode;
    /** A number for a rail's fixed card, `'100%'` inside a grid. */
    width?: number | string;
}

const FORMAT_LABELS: Record<ContentType, string> = {
    manga: 'Manga',
    comic: 'Comic',
    novel: 'Novel',
    book: 'Book',
    audiobook: 'Audio',
    other: 'Other',
};

export const EntityCard = ({
    title,
    to,
    coverUrl,
    meta,
    contentType,
    showFormatBadge = false,
    overlay,
    width = ENTITY_CARD_WIDTH,
}: EntityCardProps) => (
    <Box
        component={Link}
        to={to}
        aria-label={title}
        sx={{ textDecoration: 'none', color: 'inherit', flex: '0 0 auto', width }}
    >
        <Box sx={{ position: 'relative' }}>
            <Box
                component="img"
                src={coverUrl || undefined}
                alt=""
                loading="lazy"
                sx={{
                    width: '100%',
                    aspectRatio: '2 / 3',
                    objectFit: 'cover',
                    borderRadius: 2,
                    display: 'block',
                    backgroundColor: 'action.hover',
                    boxShadow: '0 4px 14px rgba(0,0,0,0.35)',
                }}
            />
            {showFormatBadge && contentType && (
                <Chip
                    label={FORMAT_LABELS[contentType]}
                    size="small"
                    sx={{
                        position: 'absolute',
                        top: 6,
                        left: 6,
                        height: 20,
                        fontSize: '0.65rem',
                        fontWeight: 700,
                        backdropFilter: 'blur(6px)',
                        backgroundColor: 'rgba(0,0,0,0.55)',
                        color: 'common.white',
                    }}
                />
            )}
            {overlay}
        </Box>
        <Stack sx={{ mt: 0.5, gap: 0.25 }}>
            <Typography
                variant="caption"
                sx={{
                    display: '-webkit-box',
                    WebkitLineClamp: 2,
                    WebkitBoxOrient: 'vertical',
                    overflow: 'hidden',
                    fontWeight: 600,
                    lineHeight: 1.25,
                }}
            >
                {title}
            </Typography>
            {meta && (
                <Typography variant="caption" color="text.secondary" noWrap>
                    {meta}
                </Typography>
            )}
        </Stack>
    </Box>
);
