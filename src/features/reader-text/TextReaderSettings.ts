/*
 * Copyright (C) Contributors to the Suwayomi project
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */

/**
 * Reader settings for reflowable text.
 *
 * The manga reader's settings do not transfer: spread and double-page logic is
 * meaningless for text, and text needs typography controls the image reader has
 * no concept of. Kept pure and separate so the values that reach injected CSS
 * are always validated — a NaN or an unsanitised font name would otherwise land
 * in a stylesheet inside the book's iframe.
 */

export const TEXT_THEMES = ['light', 'sepia', 'dark'] as const;
export type TextTheme = (typeof TEXT_THEMES)[number];

export const TEXT_FLOWS = ['paginated', 'scrolled'] as const;
export type TextFlow = (typeof TEXT_FLOWS)[number];

/**
 * Restricted to a fixed set of CSS-safe generic families and web-safe names.
 * These are interpolated into a stylesheet, so the set is an allow-list rather
 * than free text.
 */
export const TEXT_FONTS = ['serif', 'sans-serif', 'Georgia', 'Palatino', 'Iowan Old Style', 'OpenDyslexic'] as const;
export type TextFont = (typeof TEXT_FONTS)[number];

export const FONT_SIZE_RANGE = { min: 12, max: 40 } as const;
export const LINE_HEIGHT_RANGE = { min: 1.1, max: 2.4 } as const;
export const MARGIN_RANGE = { min: 0, max: 20 } as const;

export interface TextReaderSettings {
    fontFamily: TextFont;
    fontSizePx: number;
    lineHeight: number;
    marginPercent: number;
    theme: TextTheme;
    flow: TextFlow;
    justify: boolean;
}

export const DEFAULT_TEXT_SETTINGS: TextReaderSettings = {
    fontFamily: 'serif',
    fontSizePx: 18,
    lineHeight: 1.5,
    marginPercent: 6,
    theme: 'light',
    flow: 'paginated',
    justify: true,
};

const clamp = (value: unknown, { min, max }: { min: number; max: number }, fallback: number): number => {
    const numeric = Number(value);
    if (!Number.isFinite(numeric)) {
        return fallback;
    }
    return Math.min(max, Math.max(min, numeric));
};

const oneOf = <T extends string>(value: unknown, allowed: readonly T[], fallback: T): T =>
    allowed.includes(value as T) ? (value as T) : fallback;

/** Coerces anything into valid settings. Never throws. */
export function normalizeTextSettings(partial: Partial<TextReaderSettings>): TextReaderSettings {
    return {
        fontFamily: oneOf(partial.fontFamily, TEXT_FONTS, DEFAULT_TEXT_SETTINGS.fontFamily),
        fontSizePx: Math.round(clamp(partial.fontSizePx, FONT_SIZE_RANGE, DEFAULT_TEXT_SETTINGS.fontSizePx)),
        lineHeight: clamp(partial.lineHeight, LINE_HEIGHT_RANGE, DEFAULT_TEXT_SETTINGS.lineHeight),
        marginPercent: Math.round(clamp(partial.marginPercent, MARGIN_RANGE, DEFAULT_TEXT_SETTINGS.marginPercent)),
        theme: oneOf(partial.theme, TEXT_THEMES, DEFAULT_TEXT_SETTINGS.theme),
        flow: oneOf(partial.flow, TEXT_FLOWS, DEFAULT_TEXT_SETTINGS.flow),
        justify: typeof partial.justify === 'boolean' ? partial.justify : DEFAULT_TEXT_SETTINGS.justify,
    };
}

/** Reads persisted settings, tolerating storage written by an older build. */
export function parseTextSettings(raw: string | null): TextReaderSettings {
    if (!raw) {
        return DEFAULT_TEXT_SETTINGS;
    }
    try {
        const parsed: unknown = JSON.parse(raw);
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
            return DEFAULT_TEXT_SETTINGS;
        }
        return normalizeTextSettings(parsed as Partial<TextReaderSettings>);
    } catch {
        return DEFAULT_TEXT_SETTINGS;
    }
}

export interface TextPalette {
    background: string;
    text: string;
    link: string;
}

const PALETTES: Record<TextTheme, TextPalette> = {
    light: { background: '#ffffff', text: '#1a1a1a', link: '#1565c0' },
    sepia: { background: '#f4ecd8', text: '#42352a', link: '#8a5a2b' },
    dark: { background: '#121212', text: '#d8d8d8', link: '#90caf9' },
};

export const textThemePalette = (theme: TextTheme): TextPalette => PALETTES[theme] ?? PALETTES.light;

/** Generic CSS families must not be quoted; specific families must be. */
const cssFontFamily = (font: TextFont): string =>
    font === 'serif' || font === 'sans-serif' ? font : `'${font}', serif`;

/**
 * The stylesheet injected into the book's document. Normalizes first, so a bad
 * stored value can never reach the CSS.
 */
export function toReaderStyle(settings: TextReaderSettings): string {
    const { fontFamily, fontSizePx, lineHeight, marginPercent, theme, justify } = normalizeTextSettings(settings);
    const palette = textThemePalette(theme);

    return `
        html, body {
            background: ${palette.background};
            color: ${palette.text};
            font-family: ${cssFontFamily(fontFamily)};
            font-size: ${fontSizePx}px;
            line-height: ${lineHeight};
        }
        body {
            padding-inline: ${marginPercent}%;
            text-align: ${justify ? 'justify' : 'start'};
            hyphens: auto;
        }
        a, a:visited { color: ${palette.link}; }
        img, svg, video { max-width: 100%; height: auto; }
    `;
}
