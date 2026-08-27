/*
 * Copyright (C) Contributors to the Suwayomi project
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */

interface DiffExtensionStoresArgs {
    /** Stores the engine currently has registered. */
    current: string[];
    /** The list the user just confirmed in the settings dialog. */
    next: string[];
    /** Entries the dialog reports as explicitly deleted. */
    removed: string[];
}

interface ExtensionStoreDiff {
    added: string[];
    removed: string[];
}

/**
 * Turns the settings dialog's whole-list output into the per-store add/remove
 * calls the engine's Extension Store API takes.
 */
export function diffExtensionStores({ current, next, removed }: DiffExtensionStoresArgs): ExtensionStoreDiff {
    const registered = new Set(current);

    return {
        added: [...new Set(next)].filter((url) => !registered.has(url)),
        removed: [...new Set(removed)].filter((url) => registered.has(url)),
    };
}

/**
 * Extension stores ship executable code, so the transport must be HTTPS. Any
 * HTTPS host is allowed — stores are self-hostable and are no longer
 * GitHub-only as the previous validation assumed.
 */
export function isValidExtensionStoreUrl(value: string): boolean {
    try {
        const url = new URL(value.trim());
        return url.protocol === 'https:' && url.hostname.length > 0;
    } catch {
        return false;
    }
}
