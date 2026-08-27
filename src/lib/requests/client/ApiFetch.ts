/*
 * Copyright (C) Contributors to the Suwayomi project
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */

/**
 * The single way to call the Gatekeeper's REST endpoints.
 *
 * `/api` paths must be absolute against the API origin. Deployed on Vercel, the
 * page origin rewrites unknown paths to `index.html`, so a relative `/api`
 * fetch returns HTML with status 200 — a failure that reads as success. Going
 * through here also guarantees the Supabase bearer token is attached, which is
 * the contract every authenticated Gatekeeper route depends on.
 *
 * GraphQL goes through `BaseClient`, which resolves the same origin.
 */

import { supabase } from '@/lib/SupabaseClient.ts';
import { resolveApiOrigin } from '@/lib/requests/client/ApiOrigin.ts';

export function buildApiUrl(origin: string, path: string): string {
    if (/^https?:\/\//i.test(path)) {
        return path;
    }

    const normalizedPath = path.startsWith('/') ? path : `/${path}`;
    if (!origin) {
        return normalizedPath;
    }

    return `${origin.replace(/\/+$/, '')}${normalizedPath}`;
}

interface CreateApiFetchArgs {
    origin: string;
    getAccessToken: () => Promise<string | null>;
    fetchImpl?: typeof fetch;
}

export type ApiFetch = (path: string, init?: RequestInit) => Promise<Response>;

export function createApiFetch({ origin, getAccessToken, fetchImpl = fetch }: CreateApiFetchArgs): ApiFetch {
    return async (path, init = {}) => {
        let token: string | null = null;
        try {
            token = await getAccessToken();
        } catch {
            // A public endpoint must stay reachable when auth is unavailable.
            token = null;
        }

        const headers = new Headers(init.headers);
        // Set last so a caller cannot pass a stale token.
        if (token) {
            headers.set('Authorization', `Bearer ${token}`);
        } else {
            headers.delete('Authorization');
        }

        return fetchImpl(buildApiUrl(origin, path), { ...init, headers });
    };
}

const apiOrigin = () =>
    resolveApiOrigin({
        configured: import.meta.env.VITE_API_BASE_URL,
        location: window.location,
    });

/** The app-wide instance. Prefer this over calling `fetch('/api/...')`. */
export const apiFetch: ApiFetch = (path, init) =>
    createApiFetch({
        origin: apiOrigin(),
        getAccessToken: async () => (await supabase.auth.getSession()).data.session?.access_token ?? null,
    })(path, init);
