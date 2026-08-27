/*
 * Copyright (C) Contributors to the Suwayomi project
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */

import Drawer from '@mui/material/Drawer';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import Slider from '@mui/material/Slider';
import ToggleButton from '@mui/material/ToggleButton';
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup';
import Switch from '@mui/material/Switch';
import FormControlLabel from '@mui/material/FormControlLabel';
import {
    FONT_SIZE_RANGE,
    LINE_HEIGHT_RANGE,
    MARGIN_RANGE,
    TEXT_FLOWS,
    TEXT_FONTS,
    TEXT_THEMES,
    type TextReaderSettings,
} from '@/features/reader-text/TextReaderSettings.ts';

interface TextSettingsSheetProps {
    open: boolean;
    settings: TextReaderSettings;
    onChange: (patch: Partial<TextReaderSettings>) => void;
    onClose: () => void;
}

const FONT_LABELS: Record<string, string> = {
    serif: 'Serif',
    'sans-serif': 'Sans',
    Georgia: 'Georgia',
    Palatino: 'Palatino',
    'Iowan Old Style': 'Iowan',
    OpenDyslexic: 'Dyslexic',
};

const Section = ({ label, children }: { label: string; children: React.ReactNode }) => (
    <Stack sx={{ gap: 1 }}>
        <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 700, letterSpacing: 0.4 }}>
            {label.toUpperCase()}
        </Typography>
        {children}
    </Stack>
);

export function TextSettingsSheet({ open, settings, onChange, onClose }: TextSettingsSheetProps) {
    return (
        <Drawer
            anchor="bottom"
            open={open}
            onClose={onClose}
            slotProps={{
                paper: {
                    sx: {
                        borderTopLeftRadius: 16,
                        borderTopRightRadius: 16,
                        backdropFilter: 'blur(12px)',
                        p: 3,
                        pb: 'calc(24px + env(safe-area-inset-bottom))',
                    },
                },
            }}
        >
            <Stack sx={{ gap: 3, maxWidth: 520, mx: 'auto', width: '100%' }}>
                <Section label="Typeface">
                    <ToggleButtonGroup
                        exclusive
                        size="small"
                        value={settings.fontFamily}
                        onChange={(_, value) => value && onChange({ fontFamily: value })}
                        sx={{ flexWrap: 'wrap' }}
                    >
                        {TEXT_FONTS.map((font) => (
                            <ToggleButton key={font} value={font} sx={{ textTransform: 'none' }}>
                                {FONT_LABELS[font] ?? font}
                            </ToggleButton>
                        ))}
                    </ToggleButtonGroup>
                </Section>

                <Section label={`Text size — ${settings.fontSizePx}px`}>
                    <Slider
                        value={settings.fontSizePx}
                        min={FONT_SIZE_RANGE.min}
                        max={FONT_SIZE_RANGE.max}
                        step={1}
                        onChange={(_, value) => onChange({ fontSizePx: value as number })}
                        aria-label="Text size"
                    />
                </Section>

                <Section label={`Line spacing — ${settings.lineHeight.toFixed(2)}`}>
                    <Slider
                        value={settings.lineHeight}
                        min={LINE_HEIGHT_RANGE.min}
                        max={LINE_HEIGHT_RANGE.max}
                        step={0.05}
                        onChange={(_, value) => onChange({ lineHeight: value as number })}
                        aria-label="Line spacing"
                    />
                </Section>

                <Section label={`Margins — ${settings.marginPercent}%`}>
                    <Slider
                        value={settings.marginPercent}
                        min={MARGIN_RANGE.min}
                        max={MARGIN_RANGE.max}
                        step={1}
                        onChange={(_, value) => onChange({ marginPercent: value as number })}
                        aria-label="Margins"
                    />
                </Section>

                <Section label="Theme">
                    <ToggleButtonGroup
                        exclusive
                        size="small"
                        value={settings.theme}
                        onChange={(_, value) => value && onChange({ theme: value })}
                    >
                        {TEXT_THEMES.map((theme) => (
                            <ToggleButton key={theme} value={theme} sx={{ textTransform: 'capitalize' }}>
                                {theme}
                            </ToggleButton>
                        ))}
                    </ToggleButtonGroup>
                </Section>

                <Section label="Layout">
                    <ToggleButtonGroup
                        exclusive
                        size="small"
                        value={settings.flow}
                        onChange={(_, value) => value && onChange({ flow: value })}
                    >
                        {TEXT_FLOWS.map((flow) => (
                            <ToggleButton key={flow} value={flow} sx={{ textTransform: 'capitalize' }}>
                                {flow}
                            </ToggleButton>
                        ))}
                    </ToggleButtonGroup>
                </Section>

                <FormControlLabel
                    control={
                        <Switch
                            checked={settings.justify}
                            onChange={(event) => onChange({ justify: event.target.checked })}
                        />
                    }
                    label="Justify text"
                />
            </Stack>
        </Drawer>
    );
}
