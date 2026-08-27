/*
 * Copyright (C) Contributors to the Suwayomi project
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */

import { useEffect, useRef } from 'react';
import Box from '@mui/material/Box';
import { type TextReaderSettings, textThemePalette, toReaderStyle } from '@/features/reader-text/TextReaderSettings.ts';
import type { RelocateDetail } from '@/features/reader-text/TextProgress.ts';
import { STABLE_VIEWPORT_HEIGHT } from '@/base/utils/Viewport.ts';

/**
 * React shell around foliate-js's `<foliate-view>` custom element.
 *
 * The element owns its own shadow DOM and paginates imperatively, so React must
 * not try to render its interior — this component creates it once per book and
 * then only pushes settings into it. foliate is loaded dynamically so the EPUB
 * engine is not in the initial bundle for a manga-only reader.
 */

export interface TextReaderControls {
    next: () => void;
    prev: () => void;
    goTo: (target: string) => void;
}

interface TextReaderViewProps {
    file: Blob | null;
    settings: TextReaderSettings;
    initialLocator: string | null;
    onRelocate: (detail: RelocateDetail) => void;
    onReady: (controls: TextReaderControls | null) => void;
    onError: (error: Error) => void;
}

const applySettings = (view: FoliateView, settings: TextReaderSettings) => {
    const { renderer } = view;
    if (!renderer) {
        return;
    }
    renderer.setAttribute('flow', settings.flow);
    renderer.setAttribute('gap', '6%');
    renderer.setAttribute('max-inline-size', '46rem');
    renderer.setStyles?.(toReaderStyle(settings));
};

export function TextReaderView({ file, settings, initialLocator, onRelocate, onReady, onError }: TextReaderViewProps) {
    const hostRef = useRef<HTMLDivElement>(null);
    const viewRef = useRef<FoliateView | null>(null);

    // Read through refs so a new callback identity does not reopen the book.
    const callbacks = useRef({ onRelocate, onReady, onError, initialLocator, settings });
    callbacks.current = { onRelocate, onReady, onError, initialLocator, settings };

    useEffect(() => {
        const host = hostRef.current;
        if (!file || !host) {
            return undefined;
        }

        let cancelled = false;
        let view: FoliateView | null = null;

        const load = async () => {
            try {
                await import('foliate-js/view.js');
                if (cancelled) return;

                view = document.createElement('foliate-view') as FoliateView;
                view.style.width = '100%';
                view.style.height = '100%';
                view.addEventListener('relocate', (event) => {
                    callbacks.current.onRelocate((event as CustomEvent<RelocateDetail>).detail);
                });
                host.append(view);
                viewRef.current = view;

                await view.open(file);
                if (cancelled) return;

                applySettings(view, callbacks.current.settings);
                await view.init({
                    lastLocation: callbacks.current.initialLocator,
                    showTextStart: !callbacks.current.initialLocator,
                });
                if (cancelled) return;

                // Navigation rejects on a book boundary; that is not an error.
                const ignoreRejection = () => {};
                callbacks.current.onReady({
                    next: () => {
                        view?.next().catch(ignoreRejection);
                    },
                    prev: () => {
                        view?.prev().catch(ignoreRejection);
                    },
                    goTo: (target) => {
                        view?.goTo(target).catch(ignoreRejection);
                    },
                });
            } catch (error) {
                if (!cancelled) {
                    callbacks.current.onError(error instanceof Error ? error : new Error(String(error)));
                }
            }
        };

        load();

        return () => {
            cancelled = true;
            callbacks.current.onReady(null);
            try {
                view?.close();
            } catch {
                // The element may never have opened a book; nothing to tear down.
            }
            view?.remove();
            viewRef.current = null;
        };
    }, [file]);

    useEffect(() => {
        if (viewRef.current) {
            applySettings(viewRef.current, settings);
        }
    }, [settings]);

    return (
        <Box
            ref={hostRef}
            sx={{
                position: 'absolute',
                inset: 0,
                // Stable unit: reflowing the text mid-scroll would move the line
                // under the reader's eye every time the URL bar hides.
                minHeight: STABLE_VIEWPORT_HEIGHT,
                backgroundColor: textThemePalette(settings.theme).background,
                overflow: 'hidden',
            }}
        />
    );
}
