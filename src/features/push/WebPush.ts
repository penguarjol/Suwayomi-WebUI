/*
 * Copyright (C) Contributors to the Suwayomi project
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */

/**
 * Pure half of web push subscription: key decoding, row shaping, and the state
 * a toggle needs to render. The I/O half is `PushNotifications.ts`.
 */

export type PushPlatform = 'web' | 'ios' | 'android';

export interface PushSubscriptionRow {
    endpoint: string;
    p256dh: string;
    auth: string;
    platform: PushPlatform;
}

/**
 * Why a subscribe control is unavailable, or `null` when it can be offered.
 * Distinguishing these matters: "denied" is a browser setting the user must
 * change themselves, while "unsupported" and "unconfigured" are ours.
 */
export type PushUnavailableReason = 'unsupported' | 'denied' | 'unconfigured';

export type PushState = 'unavailable' | 'off' | 'on';

/**
 * VAPID keys travel as base64url; `PushManager.subscribe` wants raw bytes.
 * @throws {Error} when the key is not decodable, rather than subscribing with
 *  a silently-corrupt key that fails later inside the browser.
 */
export function urlBase64ToUint8Array(base64Url: string): Uint8Array<ArrayBuffer> {
    const trimmed = base64Url.trim();
    if (!trimmed) {
        throw new Error('VAPID public key is empty');
    }

    const padding = '='.repeat((4 - (trimmed.length % 4)) % 4);
    const base64 = (trimmed + padding).replace(/-/g, '+').replace(/_/g, '/');

    let raw: string;
    try {
        raw = atob(base64);
    } catch {
        throw new Error('VAPID public key is not valid base64url');
    }

    // Explicit ArrayBuffer (not ArrayBufferLike) so this satisfies BufferSource
    // for PushManager.subscribe.
    const bytes = new Uint8Array(new ArrayBuffer(raw.length));
    for (let i = 0; i < raw.length; i += 1) {
        bytes[i] = raw.charCodeAt(i);
    }
    return bytes;
}

const encodeKey = (buffer: ArrayBuffer | null): string => {
    if (!buffer) return '';
    const bytes = new Uint8Array(buffer);
    let binary = '';
    bytes.forEach((byte) => {
        binary += String.fromCharCode(byte);
    });
    return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};

/**
 * Maps a browser subscription onto a `push_subscriptions` row.
 * Returns null when either key is missing — a row without both keys can never
 * be delivered to, so storing it would only produce permanent send failures.
 */
export function subscriptionToRow(
    subscription: Pick<PushSubscription, 'endpoint' | 'getKey'>,
    platform: PushPlatform = 'web',
): PushSubscriptionRow | null {
    const p256dh = encodeKey(subscription.getKey('p256dh'));
    const auth = encodeKey(subscription.getKey('auth'));

    if (!subscription.endpoint || !p256dh || !auth) {
        return null;
    }

    return { endpoint: subscription.endpoint, p256dh, auth, platform };
}

export function unavailableReason({
    supported,
    permission,
    publicKey,
}: {
    supported: boolean;
    permission: NotificationPermission;
    publicKey: string | null;
}): PushUnavailableReason | null {
    if (!supported) return 'unsupported';
    if (permission === 'denied') return 'denied';
    if (!publicKey) return 'unconfigured';
    return null;
}

export const pushState = ({
    reason,
    subscribed,
}: {
    reason: PushUnavailableReason | null;
    subscribed: boolean;
}): PushState => {
    if (reason) return 'unavailable';
    return subscribed ? 'on' : 'off';
};

export const isPushSupported = (): boolean =>
    typeof window !== 'undefined' &&
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window;
