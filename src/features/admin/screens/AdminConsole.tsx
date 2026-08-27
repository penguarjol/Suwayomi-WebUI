/*
 * Copyright (C) Contributors to the Suwayomi project
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import Box from '@mui/material/Box';
import Stack from '@mui/material/Stack';
import Tab from '@mui/material/Tab';
import Tabs from '@mui/material/Tabs';
import Typography from '@mui/material/Typography';
import Switch from '@mui/material/Switch';
import TextField from '@mui/material/TextField';
import MenuItem from '@mui/material/MenuItem';
import Button from '@mui/material/Button';
import IconButton from '@mui/material/IconButton';
import Avatar from '@mui/material/Avatar';
import Pagination from '@mui/material/Pagination';
import Chip from '@mui/material/Chip';
import ToggleButton from '@mui/material/ToggleButton';
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup';
import DeleteIcon from '@mui/icons-material/Delete';
import { requestManager } from '@/lib/requests/RequestManager.ts';
import { DEFAULT_SUBSCRIPTION_PLANS, DEFAULT_TOKEN_PACKS, useBillingStore } from '@/features/billing/Billing.ts';
import {
    Admin,
    AdminActivity,
    AdminLedgerEntry,
    AdminStats,
    AdminUser,
    ChapterSchedule,
    GlobalSource,
} from '@/features/admin/services/Admin.ts';
import { Extensions } from '@/features/browse/extensions/Extensions.tsx';
import { FeedbackItem, getFeedback, setFeedbackStatus } from '@/features/feedback/Feedback.ts';
import { DmcaAction, DmcaReport, DmcaStatus, listDmcaReports, resolveDmcaReport } from '@/features/legal/Dmca.ts';
import {
    AdCampaign,
    AdPlacement,
    createAdCampaign,
    deleteAdCampaign,
    listAdCampaigns,
    setAdCampaignActive,
} from '@/features/ads/InternalAds.ts';
import {
    AvatarReport,
    adminRemoveAvatar,
    dismissAvatarReport,
    getAvatarReports,
} from '@/features/profile/PublicProfile.ts';
import { Confirmation } from '@/base/AppAwaitableComponent.ts';
import { UserAvatar } from '@/features/profile/components/UserAvatar.tsx';
import {
    PAYOUT_ACTIONS,
    PayoutAction,
    PayoutRequest,
    PayoutRequestStatus,
    canApply,
    formatCents,
    isOpen,
    listPayouts,
    resolvePayout,
} from '@/features/admin/services/Payouts.ts';
import {
    Campaign,
    createCampaign,
    deleteCampaign,
    listAllCampaigns,
    setCampaignActive,
} from '@/features/campaigns/Campaigns.ts';
import { useAppTitle } from '@/features/navigation-bar/hooks/useAppTitle.ts';
import { LoadingPlaceholder } from '@/base/components/feedback/LoadingPlaceholder.tsx';
import { AppRoutes } from '@/base/AppRoute.constants.ts';
import { makeToast } from '@/base/utils/Toast.ts';
import { getErrorMessage } from '@/lib/HelperFunctions.ts';

type SourceState = { enabled: boolean; hidden: boolean; name: string | null; featured?: boolean };

type SourceFilter = 'all' | 'visible' | 'admin' | 'off';
const SOURCE_PAGE_SIZE = 20;

const SourceManager = () => {
    const { data, loading } = requestManager.useGetSourceList();
    const [state, setState] = useState<Record<string, SourceState>>({});
    const [query, setQuery] = useState('');
    const [filter, setFilter] = useState<SourceFilter>('all');
    const [page, setPage] = useState(1);

    useEffect(() => {
        Admin.getGlobalSources()
            .then((rows: GlobalSource[]) => {
                const next: Record<string, SourceState> = {};
                rows.forEach((row) => {
                    next[row.source_id] = {
                        enabled: row.enabled,
                        hidden: row.hidden,
                        name: row.name,
                        featured: row.featured,
                    };
                });
                setState(next);
            })
            .catch((e) => makeToast('Failed to load source settings', 'error', getErrorMessage(e)));
    }, []);

    const matchesFilter = (s: SourceState) => {
        switch (filter) {
            case 'visible':
                return s.enabled && !s.hidden;
            case 'admin':
                return s.hidden;
            case 'off':
                return !s.enabled && !s.hidden;
            default:
                return true;
        }
    };

    const sources = useMemo(() => {
        const nodes = data?.sources.nodes ?? [];
        const q = query.trim().toLowerCase();
        return [...nodes]
            .filter((s) => !q || s.displayName.toLowerCase().includes(q) || (s.lang ?? '').toLowerCase().includes(q))
            .filter((s) => matchesFilter(state[s.id] ?? { enabled: false, hidden: false, name: s.displayName }))
            .sort((a, b) => a.displayName.localeCompare(b.displayName));
    }, [data?.sources.nodes, query, filter, state]);

    useEffect(() => {
        setPage(1);
    }, [query, filter]);

    const pageCount = Math.max(1, Math.ceil(sources.length / SOURCE_PAGE_SIZE));
    const currentPage = Math.min(page, pageCount);
    const visible = sources.slice((currentPage - 1) * SOURCE_PAGE_SIZE, currentPage * SOURCE_PAGE_SIZE);

    const update = async (id: string, name: string, isNsfw: boolean, patch: Partial<SourceState>) => {
        const current = state[id] ?? { enabled: false, hidden: false, name };
        const next = { ...current, ...patch, name };
        setState((prev) => ({ ...prev, [id]: next })); // optimistic
        try {
            await Admin.upsertGlobalSource(id, name, next.enabled, next.hidden, isNsfw, !!next.featured);
        } catch (e) {
            setState((prev) => ({ ...prev, [id]: current })); // revert
            makeToast('Failed to update source', 'error', getErrorMessage(e));
        }
    };

    if (loading) return <LoadingPlaceholder />;

    return (
        <Stack sx={{ gap: 2 }}>
            <Typography variant="body2" color="text.secondary">
                These are the sources from your installed extensions. Enable a source to make it visible to all users.
                Admin-only keeps it usable by admins but hidden from everyone else. Disabled sources are off for
                everyone. 18+ sources are always admin-only and can never be made visible to regular users. To add or
                remove sources, use the Extensions tab.
            </Typography>
            <Stack sx={{ flexDirection: 'row', gap: 1.5, flexWrap: 'wrap', alignItems: 'center' }}>
                <TextField
                    size="small"
                    label="Search sources"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    sx={{ minWidth: 240, flex: 1 }}
                />
                <ToggleButtonGroup
                    size="small"
                    exclusive
                    value={filter}
                    onChange={(_, value) => value && setFilter(value)}
                >
                    <ToggleButton value="all" sx={{ textTransform: 'none' }}>
                        All
                    </ToggleButton>
                    <ToggleButton value="visible" sx={{ textTransform: 'none' }}>
                        Visible
                    </ToggleButton>
                    <ToggleButton value="admin" sx={{ textTransform: 'none' }}>
                        Admin-only
                    </ToggleButton>
                    <ToggleButton value="off" sx={{ textTransform: 'none' }}>
                        Off
                    </ToggleButton>
                </ToggleButtonGroup>
            </Stack>
            <Typography variant="caption" color="text.secondary">
                {sources.length} source{sources.length === 1 ? '' : 's'}
            </Typography>
            <Stack sx={{ gap: 1 }}>
                {visible.map((source) => {
                    const s = state[source.id] ?? { enabled: false, hidden: false, name: source.displayName };
                    return (
                        <Stack
                            key={source.id}
                            sx={{
                                flexDirection: 'row',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                gap: 2,
                                p: 1.5,
                                borderRadius: 2,
                                border: '1px solid rgba(255,255,255,0.06)',
                                flexWrap: 'wrap',
                            }}
                        >
                            <Stack sx={{ flexDirection: 'row', alignItems: 'center', gap: 1.5, minWidth: 0 }}>
                                <Avatar
                                    src={requestManager.getValidImgUrlFor(source.iconUrl)}
                                    alt={source.displayName}
                                    variant="rounded"
                                    sx={{ width: 36, height: 36, bgcolor: 'action.hover' }}
                                >
                                    {source.displayName.charAt(0)}
                                </Avatar>
                                <Stack sx={{ minWidth: 0 }}>
                                    <Typography sx={{ fontWeight: 600 }} noWrap>
                                        {source.displayName}
                                    </Typography>
                                    <Typography variant="caption" color="text.secondary">
                                        {source.lang?.toUpperCase()} · {source.id}
                                        {source.isNsfw ? ' · 18+' : ''}
                                    </Typography>
                                </Stack>
                            </Stack>
                            {source.isNsfw ? (
                                <Chip size="small" color="warning" variant="outlined" label="18+ · admin-only" />
                            ) : (
                                <Stack sx={{ flexDirection: 'row', gap: 2, alignItems: 'center' }}>
                                    <Stack sx={{ alignItems: 'center' }}>
                                        <Switch
                                            checked={s.enabled}
                                            onChange={(e) =>
                                                update(source.id, source.displayName, false, {
                                                    enabled: e.target.checked,
                                                })
                                            }
                                        />
                                        <Typography variant="caption">Visible</Typography>
                                    </Stack>
                                    <Stack sx={{ alignItems: 'center' }}>
                                        <Switch
                                            color="warning"
                                            checked={s.hidden}
                                            onChange={(e) =>
                                                update(source.id, source.displayName, false, {
                                                    hidden: e.target.checked,
                                                })
                                            }
                                        />
                                        <Typography variant="caption">Admin-only</Typography>
                                    </Stack>
                                    <Stack sx={{ alignItems: 'center' }}>
                                        <Switch
                                            color="primary"
                                            checked={!!s.featured}
                                            onChange={(e) =>
                                                update(source.id, source.displayName, false, {
                                                    featured: e.target.checked,
                                                })
                                            }
                                        />
                                        <Typography variant="caption">Featured</Typography>
                                    </Stack>
                                </Stack>
                            )}
                        </Stack>
                    );
                })}
                {!sources.length && (
                    <Typography color="text.secondary">
                        No sources match. Install extensions first (Extensions tab) or adjust the filter.
                    </Typography>
                )}
            </Stack>
            {pageCount > 1 && (
                <Stack sx={{ alignItems: 'center', mt: 1 }}>
                    <Pagination
                        count={pageCount}
                        page={currentPage}
                        onChange={(_, value) => setPage(value)}
                        size="small"
                    />
                </Stack>
            )}
        </Stack>
    );
};

const FastPassScheduler = () => {
    const [schedules, setSchedules] = useState<ChapterSchedule[]>([]);
    const [mangaId, setMangaId] = useState('');
    const [chapterId, setChapterId] = useState('');
    const [days, setDays] = useState('7');
    const [cost, setCost] = useState('5');
    const [busy, setBusy] = useState(false);

    const refresh = () =>
        Admin.getSchedules()
            .then(setSchedules)
            .catch(() => setSchedules([]));
    useEffect(() => {
        refresh();
    }, []);

    const create = async () => {
        if (!mangaId.trim() || !chapterId.trim()) {
            makeToast('Manga id and chapter id are required', 'warning');
            return;
        }
        setBusy(true);
        try {
            const releaseDate = new Date(Date.now() + Number(days) * 86400000).toISOString();
            await Admin.createSchedule(mangaId.trim(), chapterId.trim(), releaseDate, Number(cost) || 5);
            makeToast('Fast Pass scheduled', 'success');
            setChapterId('');
            refresh();
        } catch (e) {
            makeToast('Failed to schedule', 'error', getErrorMessage(e));
        } finally {
            setBusy(false);
        }
    };

    const remove = async (id: string) => {
        try {
            await Admin.deleteSchedule(id);
            refresh();
        } catch (e) {
            makeToast('Failed to delete', 'error', getErrorMessage(e));
        }
    };

    return (
        <Stack sx={{ gap: 3 }}>
            <Typography variant="body2" color="text.secondary">
                Gate a chapter behind Fast Pass until its release date. Use the engine chapter id (visible in the
                chapter list URL). After the release date it becomes free for everyone.
            </Typography>
            <Stack sx={{ flexDirection: 'row', gap: 1.5, flexWrap: 'wrap', alignItems: 'center' }}>
                <TextField size="small" label="Manga id" value={mangaId} onChange={(e) => setMangaId(e.target.value)} />
                <TextField
                    size="small"
                    label="Chapter id"
                    value={chapterId}
                    onChange={(e) => setChapterId(e.target.value)}
                />
                <TextField
                    size="small"
                    label="Release in (days)"
                    type="number"
                    value={days}
                    onChange={(e) => setDays(e.target.value)}
                    sx={{ width: 140 }}
                />
                <TextField
                    size="small"
                    label="Cost (Coins)"
                    type="number"
                    value={cost}
                    onChange={(e) => setCost(e.target.value)}
                    sx={{ width: 130 }}
                />
                <Button variant="contained" disabled={busy} onClick={create} sx={{ textTransform: 'none' }}>
                    Schedule
                </Button>
            </Stack>

            <Stack sx={{ gap: 1 }}>
                <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
                    Scheduled ({schedules.length})
                </Typography>
                {schedules.map((schedule) => (
                    <Stack
                        key={schedule.id}
                        sx={{
                            flexDirection: 'row',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            p: 1.25,
                            borderRadius: 2,
                            border: '1px solid rgba(255,255,255,0.06)',
                        }}
                    >
                        <Typography variant="body2">
                            {`Manga ${schedule.manga_id} · Ch ${schedule.chapter_id} · ${schedule.token_cost} Coins · free ${new Date(schedule.release_date).toLocaleString()}`}
                        </Typography>
                        <IconButton size="small" aria-label="delete schedule" onClick={() => remove(schedule.id)}>
                            <DeleteIcon fontSize="small" />
                        </IconButton>
                    </Stack>
                ))}
                {!schedules.length && <Typography color="text.secondary">No Fast Pass chapters scheduled.</Typography>}
            </Stack>
        </Stack>
    );
};

const GrantCoins = () => {
    const [email, setEmail] = useState('');
    const [amount, setAmount] = useState('50');
    const [busy, setBusy] = useState(false);
    const [ledger, setLedger] = useState<{ user_id: string; delta: number; reason: string; created_at: string }[]>([]);

    const refresh = () =>
        Admin.getRecentLedger()
            .then(setLedger)
            .catch(() => setLedger([]));
    useEffect(() => {
        refresh();
    }, []);

    const grant = async () => {
        if (!email.trim()) return;
        setBusy(true);
        try {
            const balance = await Admin.grantTokens(email.trim(), Number(amount) || 0);
            makeToast(`Granted. New balance: ${balance} Coins`, 'success');
            refresh();
        } catch (e) {
            makeToast('Grant failed', 'error', getErrorMessage(e));
        } finally {
            setBusy(false);
        }
    };

    return (
        <Stack sx={{ gap: 3 }}>
            <Typography variant="body2" color="text.secondary">
                Grant Coins to a user by email (for support, campaigns, or compensation). Every grant is recorded in the
                token ledger below.
            </Typography>
            <Stack sx={{ flexDirection: 'row', gap: 1.5, flexWrap: 'wrap', alignItems: 'center' }}>
                <TextField size="small" label="User email" value={email} onChange={(e) => setEmail(e.target.value)} />
                <TextField
                    size="small"
                    label="Coins"
                    type="number"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    sx={{ width: 120 }}
                />
                <Button variant="contained" disabled={busy} onClick={grant} sx={{ textTransform: 'none' }}>
                    Grant
                </Button>
            </Stack>
            <Stack sx={{ gap: 1 }}>
                <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
                    Recent token activity
                </Typography>
                {ledger.map((row, idx) => (
                    <Stack
                        // eslint-disable-next-line react/no-array-index-key
                        key={`${row.user_id}-${row.created_at}-${idx}`}
                        sx={{
                            flexDirection: 'row',
                            justifyContent: 'space-between',
                            p: 1,
                            borderRadius: 1.5,
                            border: '1px solid rgba(255,255,255,0.06)',
                        }}
                    >
                        <Typography variant="caption">{`${row.reason} · ${row.user_id.slice(0, 8)}…`}</Typography>
                        <Typography
                            variant="caption"
                            sx={{ fontWeight: 700, color: row.delta >= 0 ? 'success.main' : 'warning.main' }}
                        >
                            {row.delta >= 0 ? `+${row.delta}` : row.delta}
                        </Typography>
                    </Stack>
                ))}
                {!ledger.length && <Typography color="text.secondary">No activity yet.</Typography>}
            </Stack>
        </Stack>
    );
};

const Analytics = () => {
    const [rows, setRows] = useState<{ manga_id: number; readers: number; chapters_read: number }[]>([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        Admin.getTopManga(25)
            .then(setRows)
            .catch(() => setRows([]))
            .finally(() => setLoading(false));
    }, []);

    if (loading) return <LoadingPlaceholder />;

    return (
        <Stack sx={{ gap: 1 }}>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
                Most-read titles across all users (by unique readers).
            </Typography>
            {rows.map((row, idx) => (
                <Stack
                    key={row.manga_id}
                    sx={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 2,
                        p: 1.25,
                        borderRadius: 1.5,
                        border: '1px solid rgba(255,255,255,0.06)',
                    }}
                >
                    <Typography sx={{ fontWeight: 800, width: 28, color: 'primary.main' }}>{idx + 1}</Typography>
                    <Typography sx={{ flexGrow: 1 }}>Manga #{row.manga_id}</Typography>
                    <Typography variant="caption" color="text.secondary">
                        {`${row.readers} readers · ${row.chapters_read} chapters`}
                    </Typography>
                </Stack>
            ))}
            {!rows.length && <Typography color="text.secondary">No reading data yet.</Typography>}
        </Stack>
    );
};

interface EditablePack {
    id: string;
    label: string;
    tokens: number;
    bonus: number;
    priceUsd: number;
}

const PricingEditor = () => {
    const [packs, setPacks] = useState<EditablePack[]>(DEFAULT_TOKEN_PACKS.map((p) => ({ ...p })));
    const [gatedCount, setGatedCount] = useState(3);
    const [unlockCost, setUnlockCost] = useState(5);
    const [busy, setBusy] = useState(false);

    useEffect(() => {
        Admin.getPricing()
            .then((cfg) => {
                if (cfg?.tokenPacks?.length) setPacks(cfg.tokenPacks as EditablePack[]);
                if (Number.isFinite(cfg?.gatedCount)) setGatedCount(Number(cfg?.gatedCount));
                if (Number.isFinite(cfg?.unlockCost)) setUnlockCost(Number(cfg?.unlockCost));
            })
            .catch(() => {});
    }, []);

    const updatePack = (id: string, field: keyof EditablePack, value: number) =>
        setPacks((prev) => prev.map((p) => (p.id === id ? { ...p, [field]: value } : p)));

    const save = async () => {
        setBusy(true);
        try {
            await Admin.setPricing({ tokenPacks: packs, plans: DEFAULT_SUBSCRIPTION_PLANS, gatedCount, unlockCost });
            makeToast('Pricing saved', 'success');
        } catch (e) {
            makeToast('Could not save pricing', 'error', getErrorMessage(e));
        } finally {
            setBusy(false);
        }
    };

    return (
        <Stack sx={{ gap: 2 }}>
            <Typography variant="body2" color="text.secondary">
                Fast Pass policy: how many of the newest chapters of every series are gated for free users, and the Coin
                cost to unlock one. Higher counts earn more but research shows aggressive gating erodes trust — 3–5 is
                the sweet spot.
            </Typography>
            <Stack sx={{ flexDirection: 'row', gap: 1.5, alignItems: 'center', flexWrap: 'wrap' }}>
                <TextField
                    size="small"
                    label="Gated chapters (newest)"
                    type="number"
                    value={gatedCount}
                    onChange={(e) => setGatedCount(Math.max(0, Number(e.target.value)))}
                    sx={{ width: 180 }}
                />
                <TextField
                    size="small"
                    label="Unlock cost (Coins)"
                    type="number"
                    value={unlockCost}
                    onChange={(e) => setUnlockCost(Math.max(1, Number(e.target.value)))}
                    sx={{ width: 160 }}
                />
            </Stack>
            <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
                Coin pack pricing shown in the Store. (Coins are credited via the payment webhook; keep the Gatekeeper
                catalog in sync for charge amounts.)
            </Typography>
            {packs.map((pack) => (
                <Stack key={pack.id} sx={{ flexDirection: 'row', gap: 1.5, alignItems: 'center', flexWrap: 'wrap' }}>
                    <Typography sx={{ width: 90, fontWeight: 700 }}>{pack.label}</Typography>
                    <TextField
                        size="small"
                        label="Coins"
                        type="number"
                        value={pack.tokens}
                        onChange={(e) => updatePack(pack.id, 'tokens', Number(e.target.value))}
                        sx={{ width: 110 }}
                    />
                    <TextField
                        size="small"
                        label="Bonus"
                        type="number"
                        value={pack.bonus}
                        onChange={(e) => updatePack(pack.id, 'bonus', Number(e.target.value))}
                        sx={{ width: 110 }}
                    />
                    <TextField
                        size="small"
                        label="Price USD"
                        type="number"
                        value={pack.priceUsd}
                        onChange={(e) => updatePack(pack.id, 'priceUsd', Number(e.target.value))}
                        sx={{ width: 120 }}
                    />
                </Stack>
            ))}
            <Box>
                <Button variant="contained" disabled={busy} onClick={save} sx={{ textTransform: 'none' }}>
                    Save pricing
                </Button>
            </Box>
        </Stack>
    );
};

const FeedbackInbox = () => {
    const [items, setItems] = useState<FeedbackItem[]>([]);
    const [loading, setLoading] = useState(true);

    const refresh = () =>
        getFeedback()
            .then(setItems)
            .catch(() => setItems([]))
            .finally(() => setLoading(false));
    useEffect(() => {
        refresh();
    }, []);

    const cycle = async (item: FeedbackItem) => {
        const order: FeedbackItem['status'][] = ['open', 'planned', 'done', 'declined'];
        const next = order[(order.indexOf(item.status) + 1) % order.length];
        try {
            await setFeedbackStatus(item.id, next);
            setItems((prev) => prev.map((i) => (i.id === item.id ? { ...i, status: next } : i)));
        } catch (e) {
            makeToast('Could not update', 'error', getErrorMessage(e));
        }
    };

    if (loading) return <LoadingPlaceholder />;

    return (
        <Stack sx={{ gap: 1 }}>
            {items.map((item) => (
                <Stack
                    key={item.id}
                    sx={{ p: 1.5, gap: 0.5, borderRadius: 1.5, border: '1px solid rgba(255,255,255,0.06)' }}
                >
                    <Stack sx={{ flexDirection: 'row', alignItems: 'center', gap: 1 }}>
                        <Typography
                            variant="caption"
                            sx={{ fontWeight: 800, textTransform: 'uppercase', color: 'primary.main' }}
                        >
                            {item.type}
                        </Typography>
                        <Typography variant="caption" color="text.secondary">
                            {new Date(item.created_at).toLocaleString()} · {item.page}
                        </Typography>
                        <Button size="small" onClick={() => cycle(item)} sx={{ ml: 'auto', textTransform: 'none' }}>
                            {item.status}
                        </Button>
                    </Stack>
                    <Typography variant="body2">{item.message}</Typography>
                </Stack>
            ))}
            {!items.length && <Typography color="text.secondary">No feedback yet.</Typography>}
        </Stack>
    );
};

const Refunds = () => {
    const [email, setEmail] = useState('');
    const [amount, setAmount] = useState('');
    const [reason, setReason] = useState('refund');
    const [paymentIntent, setPaymentIntent] = useState('');
    const [busy, setBusy] = useState(false);

    const refund = async () => {
        if (!email.trim() || !Number(amount)) {
            makeToast('Enter a user email and amount', 'warning');
            return;
        }
        setBusy(true);
        try {
            const balance = await Admin.refund(email.trim(), Number(amount), reason.trim());
            if (paymentIntent.trim()) {
                const result = await Admin.stripeRefund(paymentIntent.trim());
                if (!result.ok) {
                    makeToast(
                        result.error === 'not_configured'
                            ? 'Coins reversed. Stripe not configured — refund the card in Stripe.'
                            : 'Coins reversed, but the Stripe refund failed.',
                        'warning',
                    );
                    return;
                }
            }
            makeToast(`Refunded. New balance: ${balance} Coins`, 'success');
        } catch (e) {
            makeToast('Refund failed', 'error', getErrorMessage(e));
        } finally {
            setBusy(false);
        }
    };

    return (
        <Stack sx={{ gap: 2 }}>
            <Typography variant="body2" color="text.secondary">
                Reverse Coins from a user (chargeback or support refund). Optionally enter the Stripe payment-intent id
                to also refund the card. Every refund is recorded in the token ledger.
            </Typography>
            <Stack sx={{ flexDirection: 'row', gap: 1.5, flexWrap: 'wrap', alignItems: 'center' }}>
                <TextField size="small" label="User email" value={email} onChange={(e) => setEmail(e.target.value)} />
                <TextField
                    size="small"
                    label="Coins to reverse"
                    type="number"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    sx={{ width: 150 }}
                />
                <TextField size="small" label="Reason" value={reason} onChange={(e) => setReason(e.target.value)} />
            </Stack>
            <Stack sx={{ flexDirection: 'row', gap: 1.5, flexWrap: 'wrap', alignItems: 'center' }}>
                <TextField
                    size="small"
                    label="Stripe payment intent (optional)"
                    value={paymentIntent}
                    onChange={(e) => setPaymentIntent(e.target.value)}
                    sx={{ minWidth: 280 }}
                />
                <Button
                    color="warning"
                    variant="contained"
                    disabled={busy}
                    onClick={refund}
                    sx={{ textTransform: 'none' }}
                >
                    Refund
                </Button>
            </Stack>
        </Stack>
    );
};

const CampaignManager = () => {
    const [campaigns, setCampaigns] = useState<Campaign[]>([]);
    const [title, setTitle] = useState('');
    const [description, setDescription] = useState('');
    const [rewardType, setRewardType] = useState<'coins' | 'premium_days'>('coins');
    const [rewardAmount, setRewardAmount] = useState('25');
    const [cooldown, setCooldown] = useState('0');
    const [busy, setBusy] = useState(false);

    const refresh = () =>
        listAllCampaigns()
            .then(setCampaigns)
            .catch(() => setCampaigns([]));
    useEffect(() => {
        refresh();
    }, []);

    const create = async () => {
        if (!title.trim()) return;
        setBusy(true);
        try {
            await createCampaign({
                title: title.trim(),
                description: description.trim(),
                reward_type: rewardType,
                reward_amount: Number(rewardAmount) || 0,
                cooldown_hours: Number(cooldown) || 0,
            });
            setTitle('');
            setDescription('');
            refresh();
        } catch (e) {
            makeToast('Could not create campaign', 'error', getErrorMessage(e));
        } finally {
            setBusy(false);
        }
    };

    const toggle = async (campaign: Campaign) => {
        await setCampaignActive(campaign.id, !campaign.active).catch(() => {});
        refresh();
    };
    const remove = async (id: string) => {
        await deleteCampaign(id).catch(() => {});
        refresh();
    };

    return (
        <Stack sx={{ gap: 3 }}>
            <Typography variant="body2" color="text.secondary">
                Run reward campaigns to drive engagement: one-time bonuses (cooldown 0) or repeatable ones (e.g. a daily
                check-in with cooldown 24). Rewards are Coins or Premium days.
            </Typography>
            <Stack sx={{ gap: 1.5, flexWrap: 'wrap' }}>
                <Stack sx={{ flexDirection: 'row', gap: 1.5, flexWrap: 'wrap' }}>
                    <TextField size="small" label="Title" value={title} onChange={(e) => setTitle(e.target.value)} />
                    <TextField
                        size="small"
                        label="Description"
                        value={description}
                        onChange={(e) => setDescription(e.target.value)}
                        sx={{ flexGrow: 1, minWidth: 180 }}
                    />
                </Stack>
                <Stack sx={{ flexDirection: 'row', gap: 1.5, flexWrap: 'wrap', alignItems: 'center' }}>
                    <ToggleButtonGroup
                        exclusive
                        size="small"
                        value={rewardType}
                        onChange={(_, value) => value && setRewardType(value)}
                    >
                        <ToggleButton value="coins" sx={{ textTransform: 'none' }}>
                            Coins
                        </ToggleButton>
                        <ToggleButton value="premium_days" sx={{ textTransform: 'none' }}>
                            Premium days
                        </ToggleButton>
                    </ToggleButtonGroup>
                    <TextField
                        size="small"
                        label="Amount"
                        type="number"
                        value={rewardAmount}
                        onChange={(e) => setRewardAmount(e.target.value)}
                        sx={{ width: 110 }}
                    />
                    <TextField
                        size="small"
                        label="Cooldown (h)"
                        type="number"
                        value={cooldown}
                        onChange={(e) => setCooldown(e.target.value)}
                        sx={{ width: 130 }}
                    />
                    <Button variant="contained" disabled={busy} onClick={create} sx={{ textTransform: 'none' }}>
                        Create
                    </Button>
                </Stack>
            </Stack>
            <Stack sx={{ gap: 1 }}>
                {campaigns.map((campaign) => (
                    <Stack
                        key={campaign.id}
                        sx={{
                            flexDirection: 'row',
                            alignItems: 'center',
                            gap: 1,
                            p: 1.25,
                            borderRadius: 1.5,
                            border: '1px solid rgba(255,255,255,0.06)',
                        }}
                    >
                        <Stack sx={{ flexGrow: 1 }}>
                            <Typography sx={{ fontWeight: 700 }}>{campaign.title}</Typography>
                            <Typography variant="caption" color="text.secondary">
                                {`${campaign.reward_amount} ${campaign.reward_type === 'coins' ? 'Coins' : 'Premium days'} · ${campaign.cooldown_hours === 0 ? 'one-time' : `every ${campaign.cooldown_hours}h`}`}
                            </Typography>
                        </Stack>
                        <Switch checked={campaign.active} onChange={() => toggle(campaign)} />
                        <IconButton size="small" aria-label="delete campaign" onClick={() => remove(campaign.id)}>
                            <DeleteIcon fontSize="small" />
                        </IconButton>
                    </Stack>
                ))}
                {!campaigns.length && <Typography color="text.secondary">No campaigns yet.</Typography>}
            </Stack>
        </Stack>
    );
};

const StatChip = ({ label, value }: { label: string; value: number }) => (
    <Stack
        sx={{
            px: 2,
            py: 1,
            borderRadius: 2,
            border: '1px solid rgba(255,255,255,0.08)',
            minWidth: 96,
            alignItems: 'flex-start',
        }}
    >
        <Typography variant="h6" sx={{ fontWeight: 800, lineHeight: 1.1 }}>
            {value}
        </Typography>
        <Typography variant="caption" color="text.secondary">
            {label}
        </Typography>
    </Stack>
);

const UsersPanel = () => {
    const [stats, setStats] = useState<AdminStats | null>(null);
    const [users, setUsers] = useState<AdminUser[]>([]);
    const [query, setQuery] = useState('');
    const [page, setPage] = useState(0);
    const [loading, setLoading] = useState(true);
    const PAGE = 25;

    useEffect(() => {
        Admin.getStats()
            .then(setStats)
            .catch(() => {});
    }, []);

    useEffect(() => {
        setLoading(true);
        Admin.listUsers(query, PAGE, page * PAGE)
            .then(setUsers)
            .catch((e) => makeToast('Failed to load users', 'error', getErrorMessage(e)))
            .finally(() => setLoading(false));
    }, [query, page]);

    return (
        <Stack sx={{ gap: 2 }}>
            <Stack sx={{ flexDirection: 'row', gap: 1, flexWrap: 'wrap' }}>
                {stats && (
                    <>
                        <StatChip label="Users" value={stats.total_users} />
                        <StatChip label="Premium" value={stats.premium_users} />
                        <StatChip label="Active 24h" value={stats.active_24h} />
                        <StatChip label="Active 7d" value={stats.active_7d} />
                        <StatChip label="Chapters read" value={stats.total_reads} />
                        <StatChip label="Library items" value={stats.library_items} />
                    </>
                )}
            </Stack>
            <TextField
                size="small"
                label="Search by email"
                value={query}
                onChange={(e) => {
                    setPage(0);
                    setQuery(e.target.value);
                }}
                sx={{ maxWidth: 320 }}
            />
            {loading ? (
                <LoadingPlaceholder />
            ) : (
                <Stack sx={{ gap: 1 }}>
                    {users.map((u) => (
                        <Stack
                            key={u.user_id}
                            sx={{ p: 1.5, borderRadius: 2, border: '1px solid rgba(255,255,255,0.06)', gap: 0.5 }}
                        >
                            <Stack sx={{ flexDirection: 'row', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
                                <Typography sx={{ fontWeight: 700 }}>{u.email}</Typography>
                                <Chip
                                    size="small"
                                    label={u.role}
                                    color={u.role === 'admin' ? 'secondary' : 'default'}
                                />
                                {u.is_premium && <Chip size="small" color="primary" label="Premium" />}
                            </Stack>
                            <Typography variant="caption" color="text.secondary">
                                {u.tokens} coins · {u.library_count} in library · {u.chapters_read} read · last active{' '}
                                {u.last_active ? new Date(u.last_active).toLocaleString() : 'never'}
                            </Typography>
                        </Stack>
                    ))}
                    {!users.length && <Typography color="text.secondary">No users found.</Typography>}
                </Stack>
            )}
            <Stack sx={{ flexDirection: 'row', justifyContent: 'center', gap: 2, alignItems: 'center' }}>
                <Button size="small" disabled={page === 0} onClick={() => setPage((p) => Math.max(0, p - 1))}>
                    Prev
                </Button>
                <Typography variant="caption">Page {page + 1}</Typography>
                <Button size="small" disabled={users.length < PAGE} onClick={() => setPage((p) => p + 1)}>
                    Next
                </Button>
            </Stack>
        </Stack>
    );
};

const ActivityPanel = () => {
    const [rows, setRows] = useState<AdminActivity[]>([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        Admin.getRecentActivity(80)
            .then(setRows)
            .catch((e) => makeToast('Failed to load activity', 'error', getErrorMessage(e)))
            .finally(() => setLoading(false));
    }, []);

    if (loading) return <LoadingPlaceholder />;

    return (
        <Stack sx={{ gap: 1 }}>
            <Typography variant="body2" color="text.secondary">
                Most recent reading activity across all users — what people are reading right now.
            </Typography>
            {rows.map((r) => (
                <Stack
                    key={`${r.user_id}-${r.manga_id}-${r.updated_at}`}
                    sx={{
                        flexDirection: 'row',
                        justifyContent: 'space-between',
                        p: 1.25,
                        borderRadius: 2,
                        border: '1px solid rgba(255,255,255,0.06)',
                        gap: 1,
                        flexWrap: 'wrap',
                    }}
                >
                    <Stack sx={{ minWidth: 0 }}>
                        <Typography sx={{ fontWeight: 600 }} noWrap>
                            {r.email}
                        </Typography>
                        <Typography variant="caption" color="text.secondary">
                            <Link to={AppRoutes.manga.path(r.manga_id)} style={{ color: 'inherit' }}>
                                manga #{r.manga_id}
                            </Link>
                            {r.chapter_index != null ? ` · ch ${r.chapter_index}` : ''}
                            {r.is_read ? ' · read' : ''}
                        </Typography>
                    </Stack>
                    <Typography variant="caption" color="text.secondary">
                        {new Date(r.updated_at).toLocaleString()}
                    </Typography>
                </Stack>
            ))}
            {!rows.length && <Typography color="text.secondary">No reading activity yet.</Typography>}
        </Stack>
    );
};

const AuditPanel = () => {
    const [rows, setRows] = useState<AdminLedgerEntry[]>([]);
    const [query, setQuery] = useState('');
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        setLoading(true);
        Admin.getLedgerWithEmail(150, query)
            .then(setRows)
            .catch((e) => makeToast('Failed to load ledger', 'error', getErrorMessage(e)))
            .finally(() => setLoading(false));
    }, [query]);

    return (
        <Stack sx={{ gap: 2 }}>
            <Typography variant="body2" color="text.secondary">
                Append-only coin ledger — every credit and debit, for full money traceability.
            </Typography>
            <TextField
                size="small"
                label="Filter by email"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                sx={{ maxWidth: 320 }}
            />
            {loading ? (
                <LoadingPlaceholder />
            ) : (
                <Stack sx={{ gap: 1 }}>
                    {rows.map((r) => (
                        <Stack
                            key={r.id}
                            sx={{
                                flexDirection: 'row',
                                justifyContent: 'space-between',
                                p: 1.25,
                                borderRadius: 2,
                                border: '1px solid rgba(255,255,255,0.06)',
                                gap: 1,
                                flexWrap: 'wrap',
                            }}
                        >
                            <Stack sx={{ minWidth: 0 }}>
                                <Typography sx={{ fontWeight: 600 }} noWrap>
                                    {r.email}
                                </Typography>
                                <Typography variant="caption" color="text.secondary">
                                    {r.reason}
                                </Typography>
                            </Stack>
                            <Stack sx={{ alignItems: 'flex-end' }}>
                                <Typography
                                    sx={{ fontWeight: 800, color: r.delta >= 0 ? 'success.main' : 'error.main' }}
                                >
                                    {r.delta >= 0 ? '+' : ''}
                                    {r.delta}
                                </Typography>
                                <Typography variant="caption" color="text.secondary">
                                    {new Date(r.created_at).toLocaleString()}
                                </Typography>
                            </Stack>
                        </Stack>
                    ))}
                    {!rows.length && <Typography color="text.secondary">No ledger entries.</Typography>}
                </Stack>
            )}
        </Stack>
    );
};

const ExtensionManager = () => (
    <Stack sx={{ gap: 1 }}>
        <Typography variant="body2" color="text.secondary">
            Install or remove source extensions. Installed sources then appear under the Sources tab, where you choose
            who can see them. This is the same catalog the standalone Extensions tab used to show.
        </Typography>
        <Box sx={{ minHeight: '60dvh', mx: -1 }}>
            <Extensions tabsMenuHeight={0} />
        </Box>
    </Stack>
);

const AdManager = () => {
    const [campaigns, setCampaigns] = useState<AdCampaign[]>([]);
    const [title, setTitle] = useState('');
    const [body, setBody] = useState('');
    const [imageUrl, setImageUrl] = useState('');
    const [ctaUrl, setCtaUrl] = useState('');
    const [ctaLabel, setCtaLabel] = useState('Learn more');
    const [placement, setPlacement] = useState<AdPlacement>('reader');
    const [kind, setKind] = useState<'house' | 'sponsor'>('house');
    const [advertiser, setAdvertiser] = useState('');
    const [weight, setWeight] = useState('1');
    const [busy, setBusy] = useState(false);

    const load = () => {
        listAdCampaigns().then(setCampaigns);
    };

    useEffect(() => {
        load();
    }, []);

    const create = async () => {
        if (!title.trim() || !ctaUrl.trim()) {
            makeToast('Title and link are required.', 'info');
            return;
        }
        setBusy(true);
        try {
            const ok = await createAdCampaign({
                title: title.trim(),
                body: body.trim() || undefined,
                image_url: imageUrl.trim() || undefined,
                cta_url: ctaUrl.trim(),
                cta_label: ctaLabel.trim() || 'Learn more',
                placement,
                kind,
                advertiser: advertiser.trim() || undefined,
                weight: Math.max(0, Number(weight) || 1),
            });
            if (ok) {
                setTitle('');
                setBody('');
                setImageUrl('');
                setCtaUrl('');
                setAdvertiser('');
                makeToast('Campaign created.', 'success');
                load();
            } else {
                makeToast('Could not create campaign.', 'error');
            }
        } finally {
            setBusy(false);
        }
    };

    return (
        <Stack sx={{ gap: 2 }}>
            <Typography variant="body2" color="text.secondary">
                Your own ad inventory: house promos and direct-sold sponsorships (100% yours, no network cut). These are
                served before the AdSense fallback. Free users see ads; Premium/admin do not.
            </Typography>

            <Stack sx={{ gap: 1, p: 2, borderRadius: 2, border: '1px solid rgba(255,255,255,0.08)' }}>
                <Typography variant="subtitle2" sx={{ fontWeight: 800 }}>
                    New campaign
                </Typography>
                <TextField size="small" label="Title" value={title} onChange={(e) => setTitle(e.target.value)} />
                <TextField
                    size="small"
                    label="Body (optional)"
                    value={body}
                    onChange={(e) => setBody(e.target.value)}
                    multiline
                    minRows={2}
                />
                <TextField
                    size="small"
                    label="Image URL (optional)"
                    value={imageUrl}
                    onChange={(e) => setImageUrl(e.target.value)}
                />
                <Stack sx={{ flexDirection: 'row', gap: 1, flexWrap: 'wrap' }}>
                    <TextField
                        size="small"
                        label="Link (CTA URL)"
                        value={ctaUrl}
                        onChange={(e) => setCtaUrl(e.target.value)}
                        sx={{ flexGrow: 1, minWidth: 200 }}
                    />
                    <TextField
                        size="small"
                        label="Button label"
                        value={ctaLabel}
                        onChange={(e) => setCtaLabel(e.target.value)}
                        sx={{ width: 150 }}
                    />
                </Stack>
                <Stack sx={{ flexDirection: 'row', gap: 1, flexWrap: 'wrap', alignItems: 'center' }}>
                    <TextField
                        size="small"
                        select
                        label="Placement"
                        value={placement}
                        onChange={(e) => setPlacement(e.target.value as AdPlacement)}
                        sx={{ width: 130 }}
                    >
                        <MenuItem value="reader">Reader</MenuItem>
                        <MenuItem value="home">Home</MenuItem>
                        <MenuItem value="library">Library</MenuItem>
                        <MenuItem value="any">Any</MenuItem>
                    </TextField>
                    <TextField
                        size="small"
                        select
                        label="Kind"
                        value={kind}
                        onChange={(e) => setKind(e.target.value as 'house' | 'sponsor')}
                        sx={{ width: 130 }}
                    >
                        <MenuItem value="house">House</MenuItem>
                        <MenuItem value="sponsor">Sponsor</MenuItem>
                    </TextField>
                    <TextField
                        size="small"
                        label="Advertiser"
                        value={advertiser}
                        onChange={(e) => setAdvertiser(e.target.value)}
                        sx={{ width: 150 }}
                    />
                    <TextField
                        size="small"
                        label="Weight"
                        type="number"
                        value={weight}
                        onChange={(e) => setWeight(e.target.value)}
                        sx={{ width: 90 }}
                    />
                    <Button variant="contained" disabled={busy} onClick={create} sx={{ textTransform: 'none' }}>
                        Create
                    </Button>
                </Stack>
            </Stack>

            <Stack sx={{ gap: 1 }}>
                {campaigns.map((c) => (
                    <Stack
                        key={c.id}
                        sx={{
                            flexDirection: 'row',
                            alignItems: 'center',
                            gap: 1,
                            p: 1.5,
                            borderRadius: 2,
                            border: '1px solid rgba(255,255,255,0.06)',
                            flexWrap: 'wrap',
                        }}
                    >
                        <Typography sx={{ fontWeight: 700, flexGrow: 1, minWidth: 160 }} noWrap>
                            {c.title}
                        </Typography>
                        <Chip size="small" variant="outlined" label={c.kind} />
                        <Chip size="small" variant="outlined" label={c.placement} />
                        <Chip size="small" variant="outlined" label={`${c.impressions} imp · ${c.clicks} clk`} />
                        <Switch
                            checked={c.active}
                            onChange={async (_, v) => {
                                await setAdCampaignActive(c.id, v);
                                load();
                            }}
                        />
                        <IconButton
                            size="small"
                            onClick={async () => {
                                await deleteAdCampaign(c.id);
                                load();
                            }}
                        >
                            <DeleteIcon fontSize="small" />
                        </IconButton>
                    </Stack>
                ))}
                {!campaigns.length && <Typography color="text.secondary">No campaigns yet.</Typography>}
            </Stack>
        </Stack>
    );
};

const DmcaQueue = () => {
    const [reports, setReports] = useState<DmcaReport[]>([]);
    const [filter, setFilter] = useState<DmcaStatus | 'all'>('pending');
    const [busy, setBusy] = useState(false);

    const load = () => {
        listDmcaReports(filter === 'all' ? undefined : filter).then(setReports);
    };

    useEffect(() => {
        load();
    }, [filter]);

    const resolve = async (id: string, action: DmcaAction) => {
        setBusy(true);
        try {
            const result = await resolveDmcaReport(id, action, `Resolved: ${action}`);
            if (result === 'resolved') {
                makeToast(
                    action === 'takedown'
                        ? 'Content taken down; creator struck (suspended at 3).'
                        : `Notice marked ${action}.`,
                    'success',
                );
                load();
            } else if (result === 'forbidden') {
                makeToast('Admin access required.', 'error');
            } else {
                makeToast('Could not resolve the notice.', 'error');
            }
        } finally {
            setBusy(false);
        }
    };

    const STATUS_COLOR: Record<DmcaStatus, 'warning' | 'success' | 'default' | 'info'> = {
        pending: 'warning',
        actioned: 'success',
        rejected: 'default',
        counter: 'info',
    };

    return (
        <Stack sx={{ gap: 1.5 }}>
            <ToggleButtonGroup
                size="small"
                exclusive
                value={filter}
                onChange={(_, v) => v && setFilter(v)}
                sx={{ alignSelf: 'flex-start' }}
            >
                <ToggleButton value="pending" sx={{ textTransform: 'none' }}>
                    Pending
                </ToggleButton>
                <ToggleButton value="actioned" sx={{ textTransform: 'none' }}>
                    Actioned
                </ToggleButton>
                <ToggleButton value="all" sx={{ textTransform: 'none' }}>
                    All
                </ToggleButton>
            </ToggleButtonGroup>

            {reports.length === 0 && (
                <Typography variant="body2" color="text.secondary">
                    No notices.
                </Typography>
            )}

            {reports.map((report) => (
                <Stack
                    key={report.id}
                    sx={{ gap: 0.75, p: 1.5, borderRadius: 2, border: '1px solid rgba(255,255,255,0.08)' }}
                >
                    <Stack sx={{ flexDirection: 'row', alignItems: 'center', gap: 1 }}>
                        <Typography sx={{ fontWeight: 700, flexGrow: 1 }} noWrap>
                            {report.subject}
                        </Typography>
                        <Chip size="small" label={report.status} color={STATUS_COLOR[report.status]} />
                    </Stack>
                    <Typography variant="body2" color="text.secondary">
                        {report.description}
                    </Typography>
                    <Typography variant="caption" color="text.secondary">
                        {`${report.target_type}${report.reporter_email ? ` · ${report.reporter_email}` : ''} · ${new Date(report.created_at).toLocaleDateString()}`}
                    </Typography>
                    {report.status === 'pending' && (
                        <Stack sx={{ flexDirection: 'row', gap: 1, mt: 0.5 }}>
                            <Button
                                size="small"
                                variant="contained"
                                color="error"
                                disabled={busy}
                                onClick={() => resolve(report.id, 'takedown')}
                                sx={{ textTransform: 'none' }}
                            >
                                Take down
                            </Button>
                            <Button
                                size="small"
                                disabled={busy}
                                onClick={() => resolve(report.id, 'reject')}
                                sx={{ textTransform: 'none' }}
                            >
                                Reject
                            </Button>
                            <Button
                                size="small"
                                disabled={busy}
                                onClick={() => resolve(report.id, 'counter')}
                                sx={{ textTransform: 'none' }}
                            >
                                Counter
                            </Button>
                        </Stack>
                    )}
                </Stack>
            ))}
        </Stack>
    );
};

const PAYOUT_STATUS_COLOR: Record<PayoutRequestStatus, 'warning' | 'info' | 'success' | 'default'> = {
    requested: 'warning',
    processing: 'info',
    paid: 'success',
    rejected: 'default',
};

const PAYOUT_ACTION_LABEL: Record<PayoutAction, string> = {
    processing: 'Mark processing',
    paid: 'Mark paid',
    rejected: 'Reject',
};

const Payouts = () => {
    const [requests, setRequests] = useState<PayoutRequest[]>([]);
    const [filter, setFilter] = useState<PayoutRequestStatus | 'all'>('requested');
    const [loading, setLoading] = useState(true);
    const [busy, setBusy] = useState<string | null>(null);
    const [notes, setNotes] = useState<Record<string, string>>({});

    const load = useCallback(async () => {
        setLoading(true);
        try {
            setRequests(await listPayouts(filter === 'all' ? undefined : filter));
        } catch (e) {
            makeToast('Could not load payout requests.', 'error', getErrorMessage(e));
        } finally {
            setLoading(false);
        }
    }, [filter]);

    useEffect(() => {
        load();
    }, [load]);

    const apply = async (request: PayoutRequest, action: PayoutAction) => {
        // Rejecting releases the hold back to the creator's ledger and marking
        // paid is irreversible, so both are confirmed; 'processing' is not.
        if (action !== 'processing') {
            const message =
                action === 'rejected'
                    ? `Reject ${formatCents(request.amount_cents)} for ${request.display_name}? The hold is credited back to their balance.`
                    : `Mark ${formatCents(request.amount_cents)} for ${request.display_name} as paid? This cannot be undone.`;
            try {
                await Confirmation.show({
                    title: 'Are you sure?',
                    message,
                    actions: { confirm: { title: action === 'rejected' ? 'Reject' : 'Mark paid' } },
                });
            } catch {
                return;
            }
        }

        setBusy(request.id);
        try {
            const result = await resolvePayout(request.id, action, notes[request.id] ?? '');
            if (result === 'ok') {
                makeToast(`Payout ${action}.`, 'success');
                await load();
            } else if (result === 'already_paid') {
                makeToast('Already paid — reversing it would pay the hold twice.', 'error');
            } else if (result === 'unchanged') {
                makeToast('Already in that state.', 'info');
            } else if (result === 'forbidden') {
                makeToast('Admin access required.', 'error');
            } else {
                makeToast(`Could not resolve the payout (${result}).`, 'error');
            }
        } finally {
            setBusy(null);
        }
    };

    const openTotal = requests.filter((request) => isOpen(request.status)).reduce((sum, r) => sum + r.amount_cents, 0);

    return (
        <Stack sx={{ gap: 1.5 }}>
            <Typography variant="body2" color="text.secondary">
                Disbursement happens in your payment provider. Marking paid only records it here; rejecting credits the
                hold back to the creator.
            </Typography>

            <Stack sx={{ flexDirection: 'row', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
                <ToggleButtonGroup size="small" exclusive value={filter} onChange={(_, v) => v && setFilter(v)}>
                    <ToggleButton value="requested" sx={{ textTransform: 'none' }}>
                        Requested
                    </ToggleButton>
                    <ToggleButton value="processing" sx={{ textTransform: 'none' }}>
                        Processing
                    </ToggleButton>
                    <ToggleButton value="paid" sx={{ textTransform: 'none' }}>
                        Paid
                    </ToggleButton>
                    <ToggleButton value="all" sx={{ textTransform: 'none' }}>
                        All
                    </ToggleButton>
                </ToggleButtonGroup>
                {openTotal > 0 && <Chip size="small" label={`${formatCents(openTotal)} outstanding`} />}
            </Stack>

            {loading && <LoadingPlaceholder />}

            {!loading && requests.length === 0 && (
                <Typography variant="body2" color="text.secondary">
                    No payout requests.
                </Typography>
            )}

            {!loading &&
                requests.map((request) => (
                    <Stack
                        key={request.id}
                        sx={{ gap: 0.75, p: 1.5, borderRadius: 2, border: '1px solid rgba(255,255,255,0.08)' }}
                    >
                        <Stack sx={{ flexDirection: 'row', alignItems: 'center', gap: 1 }}>
                            <Typography sx={{ fontWeight: 700, flexGrow: 1 }} noWrap>
                                {request.display_name}
                            </Typography>
                            <Typography sx={{ fontWeight: 900 }}>{formatCents(request.amount_cents)}</Typography>
                            <Chip size="small" label={request.status} color={PAYOUT_STATUS_COLOR[request.status]} />
                        </Stack>
                        <Typography variant="caption" color="text.secondary">
                            {`${request.payout_email ?? 'no payout email on file'} · remaining balance ${formatCents(
                                request.balance_cents,
                            )} · requested ${new Date(request.created_at).toLocaleDateString()}`}
                        </Typography>
                        {request.note && (
                            <Typography variant="body2" color="text.secondary">
                                {request.note}
                            </Typography>
                        )}
                        {!request.payout_email && isOpen(request.status) && (
                            <Typography variant="caption" color="warning.main">
                                No payout email — collect one from the creator before paying.
                            </Typography>
                        )}
                        {isOpen(request.status) && (
                            <TextField
                                size="small"
                                label="Note (stored on the request)"
                                value={notes[request.id] ?? ''}
                                onChange={(e) => setNotes((prev) => ({ ...prev, [request.id]: e.target.value }))}
                            />
                        )}
                        <Stack sx={{ flexDirection: 'row', gap: 1, mt: 0.5, flexWrap: 'wrap' }}>
                            {PAYOUT_ACTIONS.filter((action) => canApply(request.status, action)).map((action) => (
                                <Button
                                    key={action}
                                    size="small"
                                    variant={action === 'paid' ? 'contained' : 'outlined'}
                                    color={action === 'rejected' ? 'error' : 'primary'}
                                    disabled={busy === request.id}
                                    onClick={() => apply(request, action)}
                                    sx={{ textTransform: 'none' }}
                                >
                                    {PAYOUT_ACTION_LABEL[action]}
                                </Button>
                            ))}
                        </Stack>
                    </Stack>
                ))}
        </Stack>
    );
};

const AvatarModeration = () => {
    const [reports, setReports] = useState<AvatarReport[]>([]);
    const [loading, setLoading] = useState(true);

    const load = useCallback(async () => {
        setLoading(true);
        setReports(await getAvatarReports());
        setLoading(false);
    }, []);

    useEffect(() => {
        load();
    }, [load]);

    const remove = async (userId: string) => {
        if (await adminRemoveAvatar(userId)) {
            makeToast('Avatar removed.', 'success');
            load();
        } else {
            makeToast('Could not remove avatar.', 'error');
        }
    };

    const dismiss = async (id: string) => {
        if (await dismissAvatarReport(id)) setReports((prev) => prev.filter((r) => r.id !== id));
    };

    if (loading) return <LoadingPlaceholder />;

    return (
        <Box>
            <Typography variant="subtitle1" sx={{ fontWeight: 800, mb: 1 }}>
                Reported avatars
            </Typography>
            {reports.length === 0 ? (
                <Typography color="text.secondary">No open reports.</Typography>
            ) : (
                <Stack sx={{ gap: 1.5 }}>
                    {reports.map((r) => (
                        <Stack key={r.id} sx={{ flexDirection: 'row', alignItems: 'center', gap: 1.5 }}>
                            <UserAvatar userId={r.reported_user_id} size={48} showOverlays={false} />
                            <Box sx={{ flexGrow: 1, minWidth: 0 }}>
                                <Typography variant="body2" sx={{ fontWeight: 700 }} noWrap>
                                    {r.reported_user_id}
                                </Typography>
                                <Typography variant="caption" color="text.secondary">
                                    {`${r.reason ?? 'reported'} · ${new Date(r.created_at).toLocaleDateString()}`}
                                </Typography>
                            </Box>
                            <Button
                                size="small"
                                color="error"
                                variant="contained"
                                onClick={() => remove(r.reported_user_id)}
                                sx={{ textTransform: 'none' }}
                            >
                                Remove avatar
                            </Button>
                            <Button size="small" onClick={() => dismiss(r.id)} sx={{ textTransform: 'none' }}>
                                Dismiss
                            </Button>
                        </Stack>
                    ))}
                </Stack>
            )}
        </Box>
    );
};

const TABS = [
    { label: 'Users', render: () => <UsersPanel /> },
    { label: 'Activity', render: () => <ActivityPanel /> },
    { label: 'Audit', render: () => <AuditPanel /> },
    { label: 'Sources', render: () => <SourceManager /> },
    { label: 'Extensions', render: () => <ExtensionManager /> },
    { label: 'Fast Pass', render: () => <FastPassScheduler /> },
    { label: 'Pricing', render: () => <PricingEditor /> },
    { label: 'Grant Coins', render: () => <GrantCoins /> },
    { label: 'Refunds', render: () => <Refunds /> },
    { label: 'Payouts', render: () => <Payouts /> },
    { label: 'Campaigns', render: () => <CampaignManager /> },
    { label: 'Analytics', render: () => <Analytics /> },
    { label: 'Feedback', render: () => <FeedbackInbox /> },
    { label: 'DMCA', render: () => <DmcaQueue /> },
    { label: 'Ads', render: () => <AdManager /> },
    { label: 'Avatars', render: () => <AvatarModeration /> },
];

export function AdminConsole() {
    useAppTitle('Admin Console');
    const isAdmin = useBillingStore((state) => state.isAdmin);
    const loaded = useBillingStore((state) => state.loaded);
    const [searchParams, setSearchParams] = useSearchParams();
    const initialTab = (() => {
        const requested = (searchParams.get('tab') ?? '').toLowerCase();
        const index = TABS.findIndex((t) => t.label.toLowerCase() === requested);
        return index >= 0 ? index : 0;
    })();
    const [tab, setTab] = useState(initialTab);
    const [rechecking, setRechecking] = useState(false);

    const selectTab = (value: number) => {
        setTab(value);
        const next = new URLSearchParams(searchParams);
        next.set('tab', TABS[value].label);
        setSearchParams(next, { replace: true });
    };

    if (!loaded) return <LoadingPlaceholder />;

    // Don't silently bounce non-admins (that looked like "the console is missing").
    // Explain exactly how to gain access and let them re-check after fixing it.
    if (!isAdmin) {
        const recheck = async () => {
            setRechecking(true);
            await useBillingStore.getState().loadProfile();
            setRechecking(false);
        };
        return (
            <Box sx={{ p: { xs: 2, sm: 3 }, maxWidth: 640, mx: 'auto' }}>
                <Typography variant="h5" sx={{ fontWeight: 900, mb: 1 }}>
                    Admin access required
                </Typography>
                <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                    Your account is signed in but its role is not <strong>admin</strong>, so the command console is
                    locked. Make your account an admin in Supabase, then re-check:
                </Typography>
                <Box
                    component="pre"
                    sx={{
                        p: 2,
                        mb: 2,
                        borderRadius: 2,
                        overflowX: 'auto',
                        background: 'rgba(255,255,255,0.05)',
                        border: '1px solid rgba(255,255,255,0.08)',
                        fontSize: 13,
                    }}
                >
                    {
                        "-- email lives in auth.users; profiles.id references it.\nupdate public.profiles\n   set role = 'admin'\n where id = (select id from auth.users where email = 'YOUR_EMAIL_HERE');"
                    }
                </Box>
                <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                    Run it in the Supabase SQL editor (or psql), then click Re-check (or reload). Once you are an admin,
                    the shield icon appears in the top bar and the Admin item shows in the menu.
                </Typography>
                <Button variant="contained" onClick={recheck} disabled={rechecking} sx={{ textTransform: 'none' }}>
                    {rechecking ? 'Checking…' : 'Re-check access'}
                </Button>
            </Box>
        );
    }

    return (
        <Box sx={{ p: { xs: 2, sm: 3 }, maxWidth: 900, mx: 'auto' }}>
            <Typography variant="h5" sx={{ fontWeight: 900, mb: 2 }}>
                Admin Console
            </Typography>
            <Tabs value={tab} onChange={(_, value) => selectTab(value)} variant="scrollable" sx={{ mb: 3 }}>
                {TABS.map((t) => (
                    <Tab key={t.label} label={t.label} sx={{ textTransform: 'none' }} />
                ))}
            </Tabs>
            {TABS[tab].render()}
        </Box>
    );
}
