/*
 * Copyright (C) Contributors to the Suwayomi project
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */

import { describe, expect, it } from 'vitest';
import { InsecureApiOriginError, resolveApiOrigin } from '@/lib/requests/client/ApiOrigin.ts';

const httpsPage = { protocol: 'https:', hostname: 'app.nexusreads.com', port: '' };
const httpPage = { protocol: 'http:', hostname: 'localhost', port: '3000' };

describe('resolveApiOrigin', () => {
    it('uses the configured API origin over the page origin', () => {
        expect(resolveApiOrigin({ configured: 'https://api.nexusreads.com', location: httpsPage })).toBe(
            'https://api.nexusreads.com',
        );
    });

    it('falls back to the page origin when nothing is configured', () => {
        expect(resolveApiOrigin({ configured: undefined, location: httpsPage })).toBe('https://app.nexusreads.com');
    });

    it('keeps a non-default port in the page-origin fallback', () => {
        expect(resolveApiOrigin({ configured: undefined, location: httpPage })).toBe('http://localhost:3000');
    });

    it('omits the port when the page origin has none, rather than emitting a trailing colon', () => {
        expect(resolveApiOrigin({ configured: undefined, location: httpsPage })).not.toMatch(/:$/);
    });

    it('trims surrounding whitespace from configuration', () => {
        expect(resolveApiOrigin({ configured: '  https://api.nexusreads.com  ', location: httpsPage })).toBe(
            'https://api.nexusreads.com',
        );
    });

    it('strips a trailing slash so callers can concatenate paths safely', () => {
        expect(resolveApiOrigin({ configured: 'https://api.nexusreads.com/', location: httpsPage })).toBe(
            'https://api.nexusreads.com',
        );
    });

    it('treats an empty string as unconfigured', () => {
        expect(resolveApiOrigin({ configured: '   ', location: httpsPage })).toBe('https://app.nexusreads.com');
    });

    // The bug this module exists to prevent: an https page talking to an http
    // API ships bearer tokens in cleartext and is silently blocked as mixed
    // content. Fail loudly at startup instead.
    it('rejects an http API origin on an https page', () => {
        expect(() => resolveApiOrigin({ configured: 'http://157.245.112.62:8080', location: httpsPage })).toThrow(
            InsecureApiOriginError,
        );
    });

    it('names the offending origin in the error so the misconfiguration is actionable', () => {
        expect(() => resolveApiOrigin({ configured: 'http://157.245.112.62:8080', location: httpsPage })).toThrow(
            /157\.245\.112\.62/,
        );
    });

    it('allows an http API origin on an http page, so local development still works', () => {
        expect(resolveApiOrigin({ configured: 'http://localhost:4567', location: httpPage })).toBe(
            'http://localhost:4567',
        );
    });

    it('allows an https API origin from an http page', () => {
        expect(resolveApiOrigin({ configured: 'https://api.nexusreads.com', location: httpPage })).toBe(
            'https://api.nexusreads.com',
        );
    });

    it('does not treat a hostname that merely contains "http" as a scheme', () => {
        expect(resolveApiOrigin({ configured: 'https://httpbin.example.com', location: httpsPage })).toBe(
            'https://httpbin.example.com',
        );
    });

    it('rejects a protocol-relative origin, which would inherit the page scheme silently', () => {
        expect(() => resolveApiOrigin({ configured: '//api.nexusreads.com', location: httpsPage })).toThrow(
            InsecureApiOriginError,
        );
    });

    it('rejects a bare host with no scheme rather than guessing one', () => {
        expect(() => resolveApiOrigin({ configured: 'api.nexusreads.com', location: httpsPage })).toThrow(
            InsecureApiOriginError,
        );
    });
});
