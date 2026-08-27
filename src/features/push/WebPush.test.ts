/*
 * Copyright (C) Contributors to the Suwayomi project
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */

import { describe, expect, it } from 'vitest';
import { pushState, subscriptionToRow, unavailableReason, urlBase64ToUint8Array } from '@/features/push/WebPush.ts';

const bufferOf = (bytes: number[]): ArrayBuffer => new Uint8Array(bytes).buffer;

describe('urlBase64ToUint8Array', () => {
    it('decodes a base64url key, translating the url-safe alphabet', () => {
        // "-_" are base64url for "+/"; a naive atob would throw or mis-decode.
        expect([...urlBase64ToUint8Array('-_8')]).toEqual([251, 255]);
    });

    it('restores stripped padding', () => {
        expect([...urlBase64ToUint8Array('QQ')]).toEqual([65]);
        expect([...urlBase64ToUint8Array('QUJD')]).toEqual([65, 66, 67]);
    });

    it('rejects an empty key rather than subscribing with nothing', () => {
        expect(() => urlBase64ToUint8Array('')).toThrow(/empty/);
        expect(() => urlBase64ToUint8Array('   ')).toThrow(/empty/);
    });

    it('rejects a malformed key instead of producing corrupt bytes', () => {
        expect(() => urlBase64ToUint8Array('!!!!')).toThrow(/base64url/);
    });
});

describe('subscriptionToRow', () => {
    const subscription = (keys: Record<string, ArrayBuffer | null>, endpoint = 'https://push.example/abc') => ({
        endpoint,
        getKey: (name: string) => keys[name] ?? null,
    });

    it('encodes both keys back to base64url', () => {
        const row = subscriptionToRow(subscription({ p256dh: bufferOf([65, 66, 67]), auth: bufferOf([68]) }));

        expect(row).toEqual({
            endpoint: 'https://push.example/abc',
            p256dh: 'QUJD',
            auth: 'RA',
            platform: 'web',
        });
    });

    it('emits url-safe characters, since the value round-trips through JSON and SQL', () => {
        const row = subscriptionToRow(subscription({ p256dh: bufferOf([251, 255]), auth: bufferOf([1]) }));

        expect(row?.p256dh).toBe('-_8');
        expect(row?.p256dh).not.toMatch(/[+/=]/);
    });

    it('rejects a subscription missing a key, which could never be delivered to', () => {
        expect(subscriptionToRow(subscription({ p256dh: bufferOf([1]), auth: null }))).toBeNull();
        expect(subscriptionToRow(subscription({ p256dh: null, auth: bufferOf([1]) }))).toBeNull();
    });

    it('rejects an empty endpoint', () => {
        expect(subscriptionToRow(subscription({ p256dh: bufferOf([1]), auth: bufferOf([1]) }, ''))).toBeNull();
    });

    it('records the platform for native shells', () => {
        const row = subscriptionToRow(subscription({ p256dh: bufferOf([1]), auth: bufferOf([1]) }), 'ios');

        expect(row?.platform).toBe('ios');
    });
});

describe('unavailableReason', () => {
    it('is null when the browser can subscribe and the server is configured', () => {
        expect(unavailableReason({ supported: true, permission: 'default', publicKey: 'k' })).toBeNull();
        expect(unavailableReason({ supported: true, permission: 'granted', publicKey: 'k' })).toBeNull();
    });

    it('separates a browser-level block from our own misconfiguration', () => {
        // Only the user can undo "denied", so the copy has to differ.
        expect(unavailableReason({ supported: true, permission: 'denied', publicKey: 'k' })).toBe('denied');
        expect(unavailableReason({ supported: true, permission: 'default', publicKey: null })).toBe('unconfigured');
        expect(unavailableReason({ supported: false, permission: 'default', publicKey: 'k' })).toBe('unsupported');
    });

    it('reports lack of support ahead of anything else', () => {
        expect(unavailableReason({ supported: false, permission: 'denied', publicKey: null })).toBe('unsupported');
    });
});

describe('pushState', () => {
    it('collapses to three renderable states', () => {
        expect(pushState({ reason: 'denied', subscribed: false })).toBe('unavailable');
        expect(pushState({ reason: null, subscribed: false })).toBe('off');
        expect(pushState({ reason: null, subscribed: true })).toBe('on');
    });

    it('is unavailable even if a stale subscription exists', () => {
        expect(pushState({ reason: 'unsupported', subscribed: true })).toBe('unavailable');
    });
});
