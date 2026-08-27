/*
 * Copyright (C) Contributors to the Suwayomi project
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */

import AutoStoriesIcon from '@mui/icons-material/AutoStories';
import List from '@mui/material/List';
import BackupIcon from '@mui/icons-material/Backup';
import ListItemIcon from '@mui/material/ListItemIcon';
import ListItemText from '@mui/material/ListItemText';
import ListItemButton from '@mui/material/ListItemButton';
import { useTranslation } from 'react-i18next';
import CollectionsOutlinedBookmarkIcon from '@mui/icons-material/CollectionsBookmarkOutlined';
import GetAppOutlinedIcon from '@mui/icons-material/GetAppOutlined';
import DnsIcon from '@mui/icons-material/Dns';
import WebIcon from '@mui/icons-material/Web';
import DeleteForeverIcon from '@mui/icons-material/DeleteForever';
import ExploreOutlinedIcon from '@mui/icons-material/ExploreOutlined';
import DevicesIcon from '@mui/icons-material/Devices';
import SyncIcon from '@mui/icons-material/Sync';
import PaletteIcon from '@mui/icons-material/Palette';
import HistoryIcon from '@mui/icons-material/History';
import { supabase } from '@/lib/SupabaseClient.ts';
import { ListItemLink } from '@/base/components/lists/ListItemLink.tsx';
import { requestManager } from '@/lib/requests/RequestManager.ts';
import { makeToast } from '@/base/utils/Toast.ts';
import { AppRoutes } from '@/base/AppRoute.constants.ts';
import { getErrorMessage } from '@/lib/HelperFunctions.ts';
import { useAppTitle } from '@/features/navigation-bar/hooks/useAppTitle.ts';
import { ImageCache } from '@/lib/service-worker/ImageCache.ts';
import { useBillingStore } from '@/features/billing/Billing.ts';
import { PushNotificationSetting } from '@/features/push/components/PushNotificationSetting.tsx';

export function Settings() {
    const { t } = useTranslation();

    useAppTitle(t('settings.title'));

    // Server/library/download/backup/extension settings are engine-operator
    // (fork) concerns — only admins should see them in the hosted product.
    const isAdmin = useBillingStore((state) => state.isAdmin);
    const [triggerClearServerCache, { loading: isClearingServerCache }] = requestManager.useClearServerCache();

    const clearCache = async () => {
        try {
            await Promise.all([triggerClearServerCache(), ImageCache.clear()]);
            makeToast(t('settings.clear_cache.label.success'), 'success');
        } catch (e) {
            makeToast(t('settings.clear_cache.label.failure'), 'error', getErrorMessage(e));
        }
    };

    return (
        <List sx={{ padding: 0 }}>
            <ListItemLink to={AppRoutes.settings.childRoutes.appearance.path}>
                <ListItemIcon>
                    <PaletteIcon />
                </ListItemIcon>
                <ListItemText primary={t('settings.appearance.title')} />
            </ListItemLink>
            <ListItemLink to={AppRoutes.settings.childRoutes.reader.path}>
                <ListItemIcon>
                    <AutoStoriesIcon />
                </ListItemIcon>
                <ListItemText primary={t('reader.settings.title.reader')} />
            </ListItemLink>
            <ListItemLink to={AppRoutes.settings.childRoutes.history.path}>
                <ListItemIcon>
                    <HistoryIcon />
                </ListItemIcon>
                <ListItemText primary={t('history.title')} />
            </ListItemLink>
            <PushNotificationSetting />
            {isAdmin && (
                <>
                    <ListItemLink to={AppRoutes.settings.childRoutes.library.path}>
                        <ListItemIcon>
                            <CollectionsOutlinedBookmarkIcon />
                        </ListItemIcon>
                        <ListItemText primary={t('library.title')} />
                    </ListItemLink>
                    <ListItemLink to={AppRoutes.settings.childRoutes.download.path}>
                        <ListItemIcon>
                            <GetAppOutlinedIcon />
                        </ListItemIcon>
                        <ListItemText primary={t('download.title.download')} />
                    </ListItemLink>
                    <ListItemLink to={AppRoutes.settings.childRoutes.tracking.path}>
                        <ListItemIcon>
                            <SyncIcon />
                        </ListItemIcon>
                        <ListItemText primary={t('tracking.title')} />
                    </ListItemLink>
                    <ListItemLink to={AppRoutes.settings.childRoutes.backup.path}>
                        <ListItemIcon>
                            <BackupIcon />
                        </ListItemIcon>
                        <ListItemText primary={t('settings.backup.title')} />
                    </ListItemLink>

                    <ListItemButton disabled={isClearingServerCache} onClick={clearCache}>
                        <ListItemIcon>
                            <DeleteForeverIcon />
                        </ListItemIcon>
                        <ListItemText
                            primary={t('settings.clear_cache.label.title')}
                            secondary={t('settings.clear_cache.label.description')}
                        />
                    </ListItemButton>
                    <ListItemLink to={AppRoutes.settings.childRoutes.browse.path}>
                        <ListItemIcon>
                            <ExploreOutlinedIcon />
                        </ListItemIcon>
                        <ListItemText primary={t('global.label.browse')} />
                    </ListItemLink>
                    <ListItemLink to={AppRoutes.settings.childRoutes.device.path}>
                        <ListItemIcon>
                            <DevicesIcon />
                        </ListItemIcon>
                        <ListItemText primary={t('settings.device.title.device')} />
                    </ListItemLink>
                    <ListItemLink to={AppRoutes.settings.childRoutes.webui.path}>
                        <ListItemIcon>
                            <WebIcon />
                        </ListItemIcon>
                        <ListItemText primary={t('settings.webui.title.webui')} />
                    </ListItemLink>
                    <ListItemLink to={AppRoutes.settings.childRoutes.server.path}>
                        <ListItemIcon>
                            <DnsIcon />
                        </ListItemIcon>
                        <ListItemText primary={t('settings.server.title.server')} />
                    </ListItemLink>
                </>
            )}

            <ListItemButton
                onClick={async () => {
                    // Try to sign out from server, but ensure local cleanup happens regardless
                    try {
                        await supabase.auth.signOut();
                    } catch (e) {
                        // eslint-disable-next-line no-console
                        console.error('SignOut failed', e);
                    } finally {
                        // Nuclear option: Clear everything to prevent any zombie session state
                        localStorage.clear();
                        sessionStorage.clear();

                        // Uses AuthManager.removeTokens() internally
                        requestManager.reset();
                        // Full navigation to home (not reload-in-place): reloading on
                        // /settings made re-login capture ?redirect=/settings and land
                        // the user back on settings instead of the library.
                        window.location.href = AppRoutes.root.path;
                    }
                }}
            >
                <ListItemIcon>
                    <DeleteForeverIcon color="error" />
                </ListItemIcon>
                <ListItemText primary="Log Out" sx={{ color: 'error.main' }} />
            </ListItemButton>
        </List>
    );
}
