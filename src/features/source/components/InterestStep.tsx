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
import MenuBookIcon from '@mui/icons-material/MenuBook';
import ImportContactsIcon from '@mui/icons-material/ImportContacts';
import HistoryEduIcon from '@mui/icons-material/HistoryEdu';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import type { ContentMode } from '@/features/catalog/CatalogRef.ts';

/**
 * The onboarding interest question, which sets the persisted content mode.
 *
 * Multi-select rather than single-choice: someone who reads both should get
 * "Everything" rather than being forced to rank their own hobbies.
 */

const CHOICES: { value: Exclude<ContentMode, 'all'>; label: string; body: string; Icon: typeof MenuBookIcon }[] = [
    {
        value: 'manga',
        label: 'Manga and comics',
        body: 'Series from the sources you enable',
        Icon: MenuBookIcon,
    },
    {
        value: 'books',
        label: 'Books and audiobooks',
        body: 'Free classics you can read here, plus a full index to search',
        Icon: ImportContactsIcon,
    },
    {
        value: 'novels',
        label: 'Novels and Originals',
        body: 'Long-form text, chapter by chapter',
        Icon: HistoryEduIcon,
    },
];

export interface InterestStepProps {
    selected: ContentMode[];
    onChange: (next: ContentMode[]) => void;
}

export const InterestStep = ({ selected, onChange }: InterestStepProps) => {
    const toggle = (value: ContentMode) =>
        onChange(selected.includes(value) ? selected.filter((item) => item !== value) : [...selected, value]);

    return (
        <>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                Pick everything you read. This decides what Discover shows you — you can change it any time from the app
                bar.
            </Typography>

            <Stack sx={{ gap: 1 }}>
                {CHOICES.map(({ value, label, body, Icon }) => {
                    const isSelected = selected.includes(value);
                    return (
                        <Box
                            key={value}
                            component="button"
                            type="button"
                            onClick={() => toggle(value)}
                            aria-pressed={isSelected}
                            sx={{
                                display: 'flex',
                                alignItems: 'center',
                                gap: 1.5,
                                width: '100%',
                                textAlign: 'left',
                                p: 1.5,
                                cursor: 'pointer',
                                borderRadius: 2,
                                color: 'inherit',
                                font: 'inherit',
                                backgroundColor: isSelected ? 'action.selected' : 'transparent',
                                border: (theme) =>
                                    `1px solid ${isSelected ? theme.palette.primary.main : 'rgba(255,255,255,0.12)'}`,
                            }}
                        >
                            <Icon color={isSelected ? 'primary' : 'inherit'} />
                            <Stack sx={{ flexGrow: 1, minWidth: 0 }}>
                                <Typography sx={{ fontWeight: 700 }}>{label}</Typography>
                                <Typography variant="caption" color="text.secondary">
                                    {body}
                                </Typography>
                            </Stack>
                            {isSelected && <CheckCircleIcon color="primary" fontSize="small" />}
                        </Box>
                    );
                })}
            </Stack>
        </>
    );
};
