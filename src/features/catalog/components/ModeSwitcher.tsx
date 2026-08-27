/*
 * Copyright (C) Contributors to the Suwayomi project
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */

import { useState } from 'react';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Menu from '@mui/material/Menu';
import MenuItem from '@mui/material/MenuItem';
import ListItemIcon from '@mui/material/ListItemIcon';
import ListItemText from '@mui/material/ListItemText';
import CheckIcon from '@mui/icons-material/Check';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import AutoAwesomeIcon from '@mui/icons-material/AutoAwesome';
import MenuBookIcon from '@mui/icons-material/MenuBook';
import ImportContactsIcon from '@mui/icons-material/ImportContacts';
import HistoryEduIcon from '@mui/icons-material/HistoryEdu';
import { CONTENT_MODES, modeLabel, useContentMode } from '@/features/catalog/ContentMode.ts';
import type { ContentMode } from '@/features/catalog/CatalogRef.ts';

/**
 * The app-bar control for the content mode.
 *
 * A switcher rather than a fifth navigation tab: mobile navigation stays four
 * items wide, and the mode is a lens over Discover, Library, and Browse rather
 * than a destination of its own.
 */

const ICONS: Record<ContentMode, typeof MenuBookIcon> = {
    all: AutoAwesomeIcon,
    manga: MenuBookIcon,
    books: ImportContactsIcon,
    novels: HistoryEduIcon,
};

export function ModeSwitcher() {
    const [anchor, setAnchor] = useState<HTMLElement | null>(null);
    const mode = useContentMode((state) => state.mode);
    const setMode = useContentMode((state) => state.setMode);

    const ActiveIcon = ICONS[mode];

    const choose = (next: ContentMode) => {
        setAnchor(null);
        if (next !== mode) {
            setMode(next);
        }
    };

    return (
        <>
            <Button
                onClick={(event) => setAnchor(event.currentTarget)}
                color="inherit"
                size="small"
                startIcon={<ActiveIcon fontSize="small" />}
                endIcon={<ExpandMoreIcon fontSize="small" />}
                aria-haspopup="menu"
                aria-label={`Showing ${modeLabel(mode)}. Change what you see.`}
                sx={{
                    textTransform: 'none',
                    fontWeight: 700,
                    borderRadius: '50px',
                    px: 1.25,
                    flexShrink: 0,
                    backgroundColor: 'rgba(255,255,255,0.08)',
                    // Icon-only on the narrowest screens: the title needs the room.
                    '& .MuiButton-startIcon': { mr: { xs: 0, sm: 0.5 } },
                    '& .MuiButton-endIcon': { display: { xs: 'none', sm: 'inherit' } },
                }}
            >
                <Box component="span" sx={{ display: { xs: 'none', sm: 'inline' } }}>
                    {modeLabel(mode)}
                </Box>
            </Button>

            <Menu anchorEl={anchor} open={!!anchor} onClose={() => setAnchor(null)}>
                {CONTENT_MODES.map((option) => {
                    const OptionIcon = ICONS[option];
                    return (
                        <MenuItem key={option} selected={option === mode} onClick={() => choose(option)}>
                            <ListItemIcon>
                                {option === mode ? <CheckIcon fontSize="small" /> : <OptionIcon fontSize="small" />}
                            </ListItemIcon>
                            <ListItemText primary={modeLabel(option)} />
                        </MenuItem>
                    );
                })}
            </Menu>
        </>
    );
}
