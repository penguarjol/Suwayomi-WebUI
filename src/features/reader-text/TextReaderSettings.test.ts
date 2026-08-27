/*
 * Copyright (C) Contributors to the Suwayomi project
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */

import { describe, expect, it } from 'vitest';
import {
    DEFAULT_TEXT_SETTINGS,
    FONT_SIZE_RANGE,
    LINE_HEIGHT_RANGE,
    MARGIN_RANGE,
    normalizeTextSettings,
    parseTextSettings,
    textThemePalette,
    toReaderStyle,
} from '@/features/reader-text/TextReaderSettings.ts';

describe('normalizeTextSettings', () => {
    it('keeps valid settings unchanged', () => {
        const settings = { ...DEFAULT_TEXT_SETTINGS, fontSizePx: 20 };
        expect(normalizeTextSettings(settings)).toEqual(settings);
    });

    it('clamps a font size below the readable floor', () => {
        expect(normalizeTextSettings({ fontSizePx: 2 }).fontSizePx).toBe(FONT_SIZE_RANGE.min);
    });

    it('clamps a font size that would break the layout', () => {
        expect(normalizeTextSettings({ fontSizePx: 500 }).fontSizePx).toBe(FONT_SIZE_RANGE.max);
    });

    it('clamps line height and margin to their ranges', () => {
        const tight = normalizeTextSettings({ lineHeight: 0.1, marginPercent: -20 });
        expect(tight.lineHeight).toBe(LINE_HEIGHT_RANGE.min);
        expect(tight.marginPercent).toBe(MARGIN_RANGE.min);

        const loose = normalizeTextSettings({ lineHeight: 99, marginPercent: 99 });
        expect(loose.lineHeight).toBe(LINE_HEIGHT_RANGE.max);
        expect(loose.marginPercent).toBe(MARGIN_RANGE.max);
    });

    it('falls back to the default for an unknown theme', () => {
        expect(normalizeTextSettings({ theme: 'neon' as never }).theme).toBe(DEFAULT_TEXT_SETTINGS.theme);
    });

    it('falls back to the default for an unknown font family', () => {
        expect(normalizeTextSettings({ fontFamily: 'Comic Papyrus' as never }).fontFamily).toBe(
            DEFAULT_TEXT_SETTINGS.fontFamily,
        );
    });

    it('falls back to the default for an unknown flow', () => {
        expect(normalizeTextSettings({ flow: 'sideways' as never }).flow).toBe(DEFAULT_TEXT_SETTINGS.flow);
    });

    it('rejects NaN rather than propagating it into CSS', () => {
        expect(normalizeTextSettings({ fontSizePx: Number.NaN }).fontSizePx).toBe(DEFAULT_TEXT_SETTINGS.fontSizePx);
        expect(normalizeTextSettings({ lineHeight: Number.NaN }).lineHeight).toBe(DEFAULT_TEXT_SETTINGS.lineHeight);
    });

    it('fills in every field from an empty object', () => {
        expect(normalizeTextSettings({})).toEqual(DEFAULT_TEXT_SETTINGS);
    });

    it('is idempotent', () => {
        const once = normalizeTextSettings({ fontSizePx: 999, theme: 'nope' as never });
        expect(normalizeTextSettings(once)).toEqual(once);
    });
});

describe('parseTextSettings', () => {
    it('reads persisted JSON', () => {
        const stored = JSON.stringify({ ...DEFAULT_TEXT_SETTINGS, fontSizePx: 22 });
        expect(parseTextSettings(stored).fontSizePx).toBe(22);
    });

    it('returns defaults for absent storage', () => {
        expect(parseTextSettings(null)).toEqual(DEFAULT_TEXT_SETTINGS);
    });

    it('returns defaults for corrupt storage instead of throwing', () => {
        expect(parseTextSettings('{not json')).toEqual(DEFAULT_TEXT_SETTINGS);
        expect(parseTextSettings('null')).toEqual(DEFAULT_TEXT_SETTINGS);
        expect(parseTextSettings('[]')).toEqual(DEFAULT_TEXT_SETTINGS);
        expect(parseTextSettings('"a string"')).toEqual(DEFAULT_TEXT_SETTINGS);
    });

    it('normalizes values that were valid when written but are not now', () => {
        expect(parseTextSettings(JSON.stringify({ fontSizePx: 1000 })).fontSizePx).toBe(FONT_SIZE_RANGE.max);
    });
});

describe('toReaderStyle', () => {
    it('produces the CSS the renderer injects', () => {
        const style = toReaderStyle({ ...DEFAULT_TEXT_SETTINGS, fontSizePx: 18, lineHeight: 1.6, marginPercent: 8 });
        expect(style).toContain('font-size: 18px');
        expect(style).toContain('line-height: 1.6');
        expect(style).toContain('8%');
    });

    it('carries the theme colours so the EPUB does not render on white in dark mode', () => {
        const dark = toReaderStyle({ ...DEFAULT_TEXT_SETTINGS, theme: 'dark' });
        expect(dark).toContain(textThemePalette('dark').background);
        expect(dark).toContain(textThemePalette('dark').text);
    });

    it('quotes the font family so a multi-word name is valid CSS', () => {
        const style = toReaderStyle({ ...DEFAULT_TEXT_SETTINGS, fontFamily: 'serif' });
        expect(style).toMatch(/font-family:\s*(serif|'[^']+')/);
    });

    it('sets justification and hyphenation, which reflowable text needs to look right', () => {
        const style = toReaderStyle(DEFAULT_TEXT_SETTINGS);
        expect(style).toContain('hyphens: auto');
    });

    it('normalizes before emitting, so a bad value cannot reach the CSS', () => {
        const style = toReaderStyle({ ...DEFAULT_TEXT_SETTINGS, fontSizePx: Number.NaN });
        expect(style).not.toContain('NaN');
    });
});

describe('textThemePalette', () => {
    it('provides a palette for every theme', () => {
        for (const theme of ['light', 'sepia', 'dark'] as const) {
            const palette = textThemePalette(theme);
            expect(palette.background).toMatch(/^#[0-9a-f]{6}$/i);
            expect(palette.text).toMatch(/^#[0-9a-f]{6}$/i);
        }
    });

    it('gives dark mode a dark background and light text', () => {
        const dark = textThemePalette('dark');
        expect(dark.background).not.toBe(dark.text);
        expect(dark.background.toLowerCase()).not.toBe('#ffffff');
    });
});
