/*
 * Copyright (C) Contributors to the Suwayomi project
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */

import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/lib/SupabaseClient.ts';
import { apiFetch } from '@/lib/requests/client/ApiFetch.ts';
import { detectPlatform } from '@/features/billing/Platform.ts';
import {
    PushState,
    PushUnavailableReason,
    isPushSupported,
    pushState,
    subscriptionToRow,
    unavailableReason,
    urlBase64ToUint8Array,
} from '@/features/push/WebPush.ts';

/**
 * I/O half of web push. Subscriptions are written straight to Supabase under
 * RLS (own rows only), matching how the rest of the per-user state works; the
 * Gatekeeper only ever sends.
 */

/** The table's platform check accepts only these three; 'pwa' maps to 'web'. */
const platformFor = (): 'web' | 'ios' | 'android' => {
    const platform = detectPlatform();
    return platform === 'ios' || platform === 'android' ? platform : 'web';
};

let cachedPublicKey: string | null | undefined;

async function fetchPublicKey(): Promise<string | null> {
    if (cachedPublicKey !== undefined) return cachedPublicKey;
    try {
        const response = await apiFetch('/api/saas/config');
        const config = await response.json();
        cachedPublicKey = typeof config?.pushPublicKey === 'string' ? config.pushPublicKey : null;
    } catch {
        cachedPublicKey = null;
    }
    return cachedPublicKey ?? null;
}

const getRegistration = (): Promise<ServiceWorkerRegistration> => navigator.serviceWorker.ready;

async function currentSubscription(): Promise<PushSubscription | null> {
    if (!isPushSupported()) return null;
    const registration = await getRegistration();
    return registration.pushManager.getSubscription();
}

async function persist(subscription: PushSubscription): Promise<void> {
    const row = subscriptionToRow(subscription, platformFor());
    if (!row) {
        throw new Error('The browser returned an incomplete push subscription');
    }

    const { data } = await supabase.auth.getUser();
    if (!data.user) throw new Error('Not authenticated');

    const { error } = await supabase
        .from('push_subscriptions')
        .upsert({ user_id: data.user.id, ...row }, { onConflict: 'user_id,endpoint' });
    if (error) throw error;
}

async function forget(endpoint: string): Promise<void> {
    const { error } = await supabase.from('push_subscriptions').delete().eq('endpoint', endpoint);
    if (error) throw error;
}

export async function enablePushNotifications(): Promise<void> {
    const publicKey = await fetchPublicKey();
    if (!publicKey) {
        throw new Error('Push notifications are not configured on the server');
    }

    const permission = await Notification.requestPermission();
    if (permission !== 'granted') {
        throw new Error('Notification permission was not granted');
    }

    const registration = await getRegistration();
    const existing = await registration.pushManager.getSubscription();
    const subscription =
        existing ??
        (await registration.pushManager.subscribe({
            // Required by every current browser; an unauthenticated push
            // subscription is no longer accepted.
            userVisibleOnly: true,
            applicationServerKey: urlBase64ToUint8Array(publicKey),
        }));

    await persist(subscription);
}

export async function disablePushNotifications(): Promise<void> {
    const subscription = await currentSubscription();
    if (!subscription) return;

    const { endpoint } = subscription;
    // Drop the row first: if unsubscribe succeeds and the delete then fails, the
    // server keeps sending to an endpoint the browser has already discarded.
    await forget(endpoint);
    await subscription.unsubscribe();
}

export interface PushToggle {
    state: PushState;
    reason: PushUnavailableReason | null;
    busy: boolean;
    error: string | null;
    toggle: () => void;
}

export function usePushNotifications(): PushToggle {
    const [subscribed, setSubscribed] = useState(false);
    const [reason, setReason] = useState<PushUnavailableReason | null>('unsupported');
    const [busy, setBusy] = useState(true);
    const [error, setError] = useState<string | null>(null);

    const sync = useCallback(async () => {
        const supported = isPushSupported();
        const publicKey = supported ? await fetchPublicKey() : null;
        const permission = supported ? Notification.permission : 'denied';

        setReason(unavailableReason({ supported, permission, publicKey }));
        setSubscribed(supported ? !!(await currentSubscription()) : false);
    }, []);

    useEffect(() => {
        let active = true;
        sync()
            .catch(() => {
                if (active) setReason('unsupported');
            })
            .finally(() => {
                if (active) setBusy(false);
            });
        return () => {
            active = false;
        };
    }, [sync]);

    const toggle = useCallback(() => {
        setBusy(true);
        setError(null);

        const run = subscribed ? disablePushNotifications : enablePushNotifications;

        run()
            .then(() => sync())
            .catch((e: Error) => {
                setError(e.message);
                // Re-read the real state: permission may now be "denied".
                return sync().catch(() => undefined);
            })
            .finally(() => setBusy(false));
    }, [subscribed, sync]);

    return { state: pushState({ reason, subscribed }), reason, busy, error, toggle };
}
