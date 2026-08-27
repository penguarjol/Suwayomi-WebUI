/*
 * Copyright (C) Contributors to the Suwayomi project
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */

import ListItem from '@mui/material/ListItem';
import ListItemIcon from '@mui/material/ListItemIcon';
import ListItemText from '@mui/material/ListItemText';
import Switch from '@mui/material/Switch';
import NotificationsIcon from '@mui/icons-material/NotificationsActive';
import { useTranslation } from 'react-i18next';
import { PushUnavailableReason } from '@/features/push/WebPush.ts';
import { usePushNotifications } from '@/features/push/PushNotifications.ts';

export const PushNotificationSetting = () => {
    const { t } = useTranslation();
    const { state, reason, busy, error, toggle } = usePushNotifications();

    /**
     * "Denied" is the case worth wording precisely: nothing the app does can
     * re-prompt, so the copy has to point at the browser's own settings.
     */
    const unavailableText = (why: PushUnavailableReason): string => {
        switch (why) {
            case 'denied':
                return t('settings.notifications.label.denied');
            case 'unconfigured':
                return t('settings.notifications.label.unconfigured');
            default:
                return t('settings.notifications.label.unsupported');
        }
    };

    const secondary = (): string => {
        if (error) return error;
        if (reason) return unavailableText(reason);
        return t('settings.notifications.label.description');
    };

    return (
        <ListItem>
            <ListItemIcon>
                <NotificationsIcon />
            </ListItemIcon>
            <ListItemText primary={t('settings.notifications.title')} secondary={secondary()} />
            <Switch
                edge="end"
                checked={state === 'on'}
                disabled={busy || state === 'unavailable'}
                onChange={toggle}
                inputProps={{ 'aria-label': t('settings.notifications.title') }}
            />
        </ListItem>
    );
};
