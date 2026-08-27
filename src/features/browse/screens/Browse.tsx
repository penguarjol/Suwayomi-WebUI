/*
 * Copyright (C) Contributors to the Suwayomi project
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */

import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import ImportContactsIcon from '@mui/icons-material/ImportContacts';
import { Sources } from '@/features/browse/sources/Sources.tsx';
import { useAppTitle } from '@/features/navigation-bar/hooks/useAppTitle.ts';
import { useContentMode } from '@/features/catalog/ContentMode.ts';
import { AppRoutes } from '@/base/AppRoute.constants.ts';

// Browse is sources-only. Extension management lives in the Admin Console
// (Admin → Extensions); it is intentionally not exposed here.
export function Browse() {
    const { t } = useTranslation();
    useAppTitle(t('global.label.browse'));
    const mode = useContentMode((state) => state.mode);

    /*
     * Browse lists manga sources, which a books-only reader has no use for. It
     * stays reachable — the mode is a lens, not a lock — but leads with the
     * shortcut to what they actually came for.
     */
    if (mode === 'books') {
        return (
            <Box sx={{ p: { xs: 1.5, sm: 2 } }}>
                <Stack
                    sx={{
                        alignItems: 'center',
                        textAlign: 'center',
                        gap: 1.5,
                        py: 5,
                        px: 2,
                        mb: 2,
                        borderRadius: 3,
                        border: '1px dashed rgba(255,255,255,0.14)',
                    }}
                >
                    <ImportContactsIcon color="primary" />
                    <Typography variant="h6" sx={{ fontWeight: 800 }}>
                        Looking for books?
                    </Typography>
                    <Typography variant="body2" color="text.secondary" sx={{ maxWidth: 420 }}>
                        Books have their own catalog and need no source setup. The manga sources below still work if you
                        want them.
                    </Typography>
                    <Button
                        component={Link}
                        to={AppRoutes.books.path()}
                        variant="contained"
                        sx={{ borderRadius: '50px', textTransform: 'none', fontWeight: 700 }}
                    >
                        Go to books
                    </Button>
                </Stack>
                <Sources tabsMenuHeight={0} />
            </Box>
        );
    }

    return <Sources tabsMenuHeight={0} />;
}
