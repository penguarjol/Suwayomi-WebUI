/*
 * Copyright (C) Contributors to the Suwayomi project
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */

/**
 * Thrown when the configured API origin would carry requests — and therefore
 * the Supabase bearer token — over cleartext HTTP from an HTTPS page.
 */
export class InsecureApiOriginError extends Error {
    public constructor(origin: string) {
        super(
            `Refusing to use API origin "${origin}": an HTTPS page must not call a plain-HTTP API. ` +
                'Set VITE_API_BASE_URL to the https:// API domain (see docs/MANUAL_SETUP.md).',
        );
        this.name = 'InsecureApiOriginError';
    }
}

interface PageLocation {
    protocol: string;
    hostname: string;
    port: string;
}

interface ResolveApiOriginArgs {
    /** Build-time `VITE_API_BASE_URL`; unset means "same origin as the page". */
    configured: string | undefined;
    location: PageLocation;
}

/**
 * Resolves the absolute origin the API is reached at, rejecting configurations
 * that would downgrade the transport.
 */
export function resolveApiOrigin({ configured, location }: ResolveApiOriginArgs): string {
    const trimmed = configured?.trim();

    if (!trimmed) {
        const port = location.port ? `:${location.port}` : '';
        return `${location.protocol}//${location.hostname}${port}`;
    }

    const origin = trimmed.replace(/\/+$/, '');
    const pageIsSecure = location.protocol === 'https:';
    const apiIsSecure = origin.startsWith('https://');

    if (pageIsSecure && !apiIsSecure) {
        throw new InsecureApiOriginError(origin);
    }

    return origin;
}
