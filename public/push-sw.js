/*
 * Copyright (C) Contributors to the Suwayomi project
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */

/*
 * Copyright (C) Contributors to the Suwayomi project
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */

/*
 * Push handlers, imported by the generated Workbox service worker
 * (`workbox.importScripts` in vite.config.ts).
 *
 * It lives in `public/` rather than `src/` so switching the PWA build to the
 * injectManifest strategy is not a prerequisite for receiving notifications.
 *
 * The payload shape is a contract with `Suwayomi-Gatekeeper/src/push.js`:
 * { title, body, url, tag, icon? }.
 */

const FALLBACK_TITLE = 'Nexus Reads';
const DEFAULT_ICON = '/web-app-manifest-192x192.png';

function readPayload(event) {
    if (!event.data) {
        return { title: FALLBACK_TITLE, body: '', url: '/', tag: 'nexus' };
    }

    try {
        const parsed = event.data.json();
        return {
            title: parsed.title || FALLBACK_TITLE,
            body: parsed.body || '',
            // Same-origin paths only: a notification must not be able to send the
            // user off-site.
            url: typeof parsed.url === 'string' && parsed.url.startsWith('/') ? parsed.url : '/',
            tag: parsed.tag || 'nexus',
            icon: parsed.icon || DEFAULT_ICON,
        };
    } catch {
        return { title: FALLBACK_TITLE, body: event.data.text(), url: '/', tag: 'nexus', icon: DEFAULT_ICON };
    }
}

self.addEventListener('push', (event) => {
    const payload = readPayload(event);

    event.waitUntil(
        self.registration.showNotification(payload.title, {
            body: payload.body,
            icon: payload.icon,
            badge: DEFAULT_ICON,
            // Same tag collapses repeats instead of stacking a wall of them.
            tag: payload.tag,
            data: { url: payload.url },
        }),
    );
});

self.addEventListener('notificationclick', (event) => {
    event.notification.close();

    const target = event.notification.data?.url || '/';

    event.waitUntil(
        (async () => {
            const clientList = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });

            // Reuse an open tab rather than opening a duplicate.
            for (const client of clientList) {
                if (new URL(client.url).origin === self.location.origin) {
                    await client.focus();
                    if ('navigate' in client) {
                        await client.navigate(target);
                    }
                    return;
                }
            }

            await self.clients.openWindow(target);
        })(),
    );
});
