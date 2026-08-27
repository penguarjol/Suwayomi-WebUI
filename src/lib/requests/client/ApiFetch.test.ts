/*
 * Copyright (C) Contributors to the Suwayomi project
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */

import { describe, expect, it, vi } from 'vitest';
import { buildApiUrl, createApiFetch } from '@/lib/requests/client/ApiFetch.ts';

/*
 * Every /api call must go to the Gatekeeper origin, not the page origin. On
 * Vercel the page origin serves index.html for unknown paths, so a relative
 * /api fetch silently returns HTML with status 200 — a failure that looks like
 * success. That is the bug this helper exists to prevent.
 */

describe('buildApiUrl', () => {
    it('prefixes the API origin', () => {
        expect(buildApiUrl('https://api.example.test', '/api/saas/config')).toBe(
            'https://api.example.test/api/saas/config',
        );
    });

    it('preserves the query string', () => {
        expect(buildApiUrl('https://api.example.test', '/api/books/search?q=austen&page=2')).toBe(
            'https://api.example.test/api/books/search?q=austen&page=2',
        );
    });

    it('does not double the slash when the origin has a trailing one', () => {
        expect(buildApiUrl('https://api.example.test/', '/api/health')).toBe('https://api.example.test/api/health');
    });

    it('accepts a path without a leading slash', () => {
        expect(buildApiUrl('https://api.example.test', 'api/health')).toBe('https://api.example.test/api/health');
    });

    it('leaves an already-absolute url alone', () => {
        expect(buildApiUrl('https://api.example.test', 'https://other.test/x')).toBe('https://other.test/x');
    });

    it('returns a same-origin-relative path when the origin is empty', () => {
        expect(buildApiUrl('', '/api/health')).toBe('/api/health');
    });
});

describe('createApiFetch', () => {
    const ok = () => ({ ok: true, status: 200 }) as Response;
    /* Typed so mock.calls carries fetch's (url, init) tuple rather than []. */
    const recorder = () => vi.fn<typeof fetch>(async () => ok());

    it('sends the request to the API origin', async () => {
        const fetchImpl = recorder();
        const apiFetch = createApiFetch({
            origin: 'https://api.example.test',
            getAccessToken: async () => null,
            fetchImpl,
        });

        await apiFetch('/api/health');
        expect(fetchImpl.mock.calls[0][0]).toBe('https://api.example.test/api/health');
    });

    it('attaches the bearer token', async () => {
        const fetchImpl = recorder();
        const apiFetch = createApiFetch({
            origin: 'https://api.example.test',
            getAccessToken: async () => 'jwt-123',
            fetchImpl,
        });

        await apiFetch('/api/books/search?q=x');
        const init = fetchImpl.mock.calls[0][1] as RequestInit;
        expect(new Headers(init.headers).get('Authorization')).toBe('Bearer jwt-123');
    });

    it('omits the header entirely when there is no session', async () => {
        const fetchImpl = recorder();
        const apiFetch = createApiFetch({
            origin: 'https://api.example.test',
            getAccessToken: async () => null,
            fetchImpl,
        });

        await apiFetch('/api/saas/config');
        const init = fetchImpl.mock.calls[0][1] as RequestInit;
        expect(new Headers(init.headers).has('Authorization')).toBe(false);
    });

    it('keeps caller-supplied headers', async () => {
        const fetchImpl = recorder();
        const apiFetch = createApiFetch({
            origin: 'https://api.example.test',
            getAccessToken: async () => 'jwt',
            fetchImpl,
        });

        await apiFetch('/api/saas/checkout', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
        });

        const init = fetchImpl.mock.calls[0][1] as RequestInit;
        const headers = new Headers(init.headers);
        expect(headers.get('Content-Type')).toBe('application/json');
        expect(headers.get('Authorization')).toBe('Bearer jwt');
        expect(init.method).toBe('POST');
    });

    it('does not let a caller override the token with a stale one', async () => {
        const fetchImpl = recorder();
        const apiFetch = createApiFetch({
            origin: 'https://api.example.test',
            getAccessToken: async () => 'fresh',
            fetchImpl,
        });

        await apiFetch('/api/x', { headers: { Authorization: 'Bearer stale' } });
        expect(new Headers((fetchImpl.mock.calls[0][1] as RequestInit).headers).get('Authorization')).toBe(
            'Bearer fresh',
        );
    });

    it('still sends the request when the session lookup fails', async () => {
        const fetchImpl = recorder();
        const apiFetch = createApiFetch({
            origin: 'https://api.example.test',
            getAccessToken: async () => {
                throw new Error('session unavailable');
            },
            fetchImpl,
        });

        // A public endpoint must remain reachable when auth is down.
        await apiFetch('/api/saas/config');
        expect(new Headers((fetchImpl.mock.calls[0][1] as RequestInit).headers).has('Authorization')).toBe(false);
    });

    it('propagates a network failure rather than returning a fake response', async () => {
        const apiFetch = createApiFetch({
            origin: 'https://api.example.test',
            getAccessToken: async () => null,
            fetchImpl: async () => {
                throw new Error('offline');
            },
        });

        await expect(apiFetch('/api/health')).rejects.toThrow('offline');
    });
});
