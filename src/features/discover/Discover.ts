/*
 * Copyright (C) Contributors to the Suwayomi project
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */

import { supabase } from '@/lib/SupabaseClient.ts';

export type TrendingWindow = 'week' | 'month' | 'all';

export interface DiscoverMangaRank {
    manga_id: number;
    rank: number;
    readers?: number;
    chapters_read?: number;
    score?: number;
    avg_rating?: number;
    review_count?: number;
}

function sinceFor(window: TrendingWindow): string | null {
    if (window === 'all') return null;
    const days = window === 'week' ? 7 : 30;
    const d = new Date();
    d.setDate(d.getDate() - days);
    return d.toISOString();
}

// Ranking RPCs change slowly; cache results in-memory so revisiting Discover
// within a session is instant instead of re-hitting Supabase on every mount.
const RANK_TTL_MS = 5 * 60 * 1000;
const rankCache = new Map<string, { value: DiscoverMangaRank[]; expires: number }>();

async function rpcRanks(fn: string, args: Record<string, unknown>): Promise<DiscoverMangaRank[]> {
    const key = `${fn}:${JSON.stringify(args)}`;
    const cached = rankCache.get(key);
    if (cached && cached.expires > Date.now()) return cached.value;
    try {
        const { data, error } = await supabase.rpc(fn, args);
        if (error) throw error;
        const value = (data ?? []).map(
            (
                row: {
                    manga_id: number;
                    rank?: number;
                    readers?: number;
                    chapters_read?: number;
                    score?: number;
                    avg_rating?: number;
                    review_count?: number;
                },
                index: number,
            ) => ({
                manga_id: Number(row.manga_id),
                rank: Number(row.rank ?? index + 1),
                readers: row.readers == null ? undefined : Number(row.readers),
                chapters_read: row.chapters_read == null ? undefined : Number(row.chapters_read),
                score: row.score == null ? undefined : Number(row.score),
                avg_rating: row.avg_rating == null ? undefined : Number(row.avg_rating),
                review_count: row.review_count == null ? undefined : Number(row.review_count),
            }),
        );
        rankCache.set(key, { value, expires: Date.now() + RANK_TTL_MS });
        return value;
    } catch {
        return [];
    }
}

async function rpcIds(fn: string, args: Record<string, unknown>): Promise<number[]> {
    return (await rpcRanks(fn, args)).map((row) => row.manga_id);
}

export const getTrendingWindowRanks = (window: TrendingWindow, limit = 12): Promise<DiscoverMangaRank[]> =>
    rpcRanks('trending_manga_window', { p_limit: limit, p_since: sinceFor(window) });

export const getRisingRanks = (limit = 12): Promise<DiscoverMangaRank[]> =>
    rpcRanks('rising_manga', { p_limit: limit });

export const getPopularReadingRanks = (limit = 12): Promise<DiscoverMangaRank[]> =>
    rpcRanks('popular_reading', { p_limit: limit });

export const getTrendingWindowIds = (window: TrendingWindow, limit = 12): Promise<number[]> =>
    rpcIds('trending_manga_window', { p_limit: limit, p_since: sinceFor(window) });

export const getRisingIds = (limit = 12): Promise<number[]> => rpcIds('rising_manga', { p_limit: limit });

export const getPopularReadingIds = (limit = 12): Promise<number[]> => rpcIds('popular_reading', { p_limit: limit });

/**
 * Minimum ratings before a title may be called "top rated". One five-star review
 * is noise, and trivially self-dealt by a creator. The rail self-hides while no
 * title clears the bar, which is the honest early-catalog behaviour.
 */
export const TOP_RATED_MIN_REVIEWS = 2;

export const getTopRatedRanks = (limit = 12, minReviews = TOP_RATED_MIN_REVIEWS): Promise<DiscoverMangaRank[]> =>
    rpcRanks('top_rated_manga', { p_limit: limit, p_min_reviews: minReviews });
