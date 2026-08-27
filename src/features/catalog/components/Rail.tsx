/*
 * Copyright (C) Contributors to the Suwayomi project
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */

import Box from '@mui/material/Box';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { ReactNode } from 'react';

export const railScrollSx = {
    flexDirection: 'row' as const,
    gap: 1.5,
    overflowX: 'auto' as const,
    pb: 1,
    px: 0.5,
    scrollbarWidth: 'thin' as const,
    WebkitOverflowScrolling: 'touch' as const,
};

export interface RailProps {
    /** Omit for a headerless continuation row under another rail's heading. */
    title?: string;
    icon?: ReactNode;
    action?: ReactNode;
    children: ReactNode;
    /**
     * Whether the rail has anything to show. Empty rails render `emptyState`,
     * or nothing at all when none is given.
     */
    isEmpty?: boolean;
    emptyState?: ReactNode;
}

/**
 * A horizontally scrolling shelf. Every format uses this, so a rail never
 * mixes formats internally by accident — the caller decides its contents, and
 * cross-format discovery is an explicit, separate rail (ADR-0013).
 */
export const Rail = ({ title, icon, action, children, isEmpty = false, emptyState }: RailProps) => {
    if (isEmpty && !emptyState) {
        return null;
    }

    return (
        <Box sx={{ mb: 3 }}>
            {title && (
                <Stack sx={{ flexDirection: 'row', alignItems: 'center', gap: 1, mb: 1, px: 0.5 }}>
                    {icon}
                    <Typography variant="subtitle1" sx={{ fontWeight: 800, flexGrow: 1 }}>
                        {title}
                    </Typography>
                    {action}
                </Stack>
            )}
            {isEmpty ? <Box sx={{ px: 0.5 }}>{emptyState}</Box> : <Stack sx={railScrollSx}>{children}</Stack>}
        </Box>
    );
};
