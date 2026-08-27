/*
 * Copyright (C) Contributors to the Suwayomi project
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */

import { supabase } from '@/lib/SupabaseClient.ts';
import { CatalogRef, refKey, rowToRef } from '@/features/catalog/CatalogRef.ts';

/**
 * Per-user library categories — the single category system (ADR-0005).
 *
 * The engine also has categories, but its data is global to the deployment, so
 * it can only ever express "what this server tracks", never "how this user
 * organizes their shelf". Engine categories therefore stay an admin/engine
 * concern (global-update and auto-download inclusion) and never surface as user
 * categories.
 *
 * Membership is keyed on the catalog ref, so a Gutenberg book files onto the
 * same shelf as an engine manga.
 */
export interface UserCategory {
    id: string;
    name: string;
    position: number;
}

export interface CategoryMembershipRow {
    category_id: string;
    manga_id?: number | null;
    source_kind?: string | null;
    external_id?: string | null;
}

/** Engine manga ids only — what the engine-backed grid query can resolve. */
export function engineIdsOf(rows: CategoryMembershipRow[]): number[] {
    return rows
        .map((row) => rowToRef(row))
        .filter((ref): ref is CatalogRef => ref !== null && ref.sourceKind === 'engine')
        .map((ref) => Number(ref.externalId))
        .filter((id) => Number.isFinite(id));
}

export function refKeysOf(rows: CategoryMembershipRow[]): Set<string> {
    const keys = new Set<string>();
    rows.forEach((row) => {
        const ref = rowToRef(row);
        if (ref) keys.add(refKey(ref));
    });
    return keys;
}

/** Next free position, so a new category lands at the end of the bar. */
export const nextPosition = (categories: readonly UserCategory[]): number =>
    categories.reduce((max, category) => Math.max(max, category.position + 1), 0);

async function requireUserId(): Promise<string> {
    const { data } = await supabase.auth.getUser();
    if (!data.user) throw new Error('Not authenticated');
    return data.user.id;
}

export async function listCategories(): Promise<UserCategory[]> {
    const { data, error } = await supabase
        .from('user_categories')
        .select('id, name, position')
        .order('position', { ascending: true });
    if (error) throw error;
    return (data ?? []) as UserCategory[];
}

export async function createCategory(name: string, position: number): Promise<void> {
    const { error } = await supabase.from('user_categories').insert({ user_id: await requireUserId(), name, position });
    if (error) throw error;
}

export async function deleteCategory(id: string): Promise<void> {
    const { error } = await supabase.from('user_categories').delete().eq('id', id);
    if (error) throw error;
}

async function membershipRows(categoryId: string): Promise<CategoryMembershipRow[]> {
    const { data, error } = await supabase
        .from('user_category_manga')
        .select('category_id, manga_id, source_kind, external_id')
        .eq('category_id', categoryId);
    if (!error) return (data ?? []) as CategoryMembershipRow[];

    // Pre-catalog-ref schema: the ref columns do not exist yet.
    const legacy = await supabase
        .from('user_category_manga')
        .select('category_id, manga_id')
        .eq('category_id', categoryId);
    if (legacy.error) throw legacy.error;
    return (legacy.data ?? []).map(
        (row) => ({ ...row, source_kind: null, external_id: null }) as CategoryMembershipRow,
    );
}

export interface CategoryMembership {
    /** Engine manga ids, for filtering the engine-backed grid query. */
    engineIds: number[];
    /** Every member keyed by ref, so non-engine formats filter too. */
    refKeys: Set<string>;
}

/** Both views of one category in a single round trip. */
export async function getCategoryMembership(categoryId: string): Promise<CategoryMembership> {
    const rows = await membershipRows(categoryId);
    return { engineIds: engineIdsOf(rows), refKeys: refKeysOf(rows) };
}

export async function getCategoryIdsForRef(ref: CatalogRef): Promise<string[]> {
    let { data, error } = await supabase
        .from('user_category_manga')
        .select('category_id')
        .eq('source_kind', ref.sourceKind)
        .eq('external_id', ref.externalId);

    if (error && ref.sourceKind === 'engine') {
        ({ data, error } = await supabase
            .from('user_category_manga')
            .select('category_id')
            .eq('manga_id', Number(ref.externalId)));
    }
    if (error) throw error;
    return (data ?? []).map((row) => String(row.category_id));
}

/**
 * Drop every category membership for an entry. Called when it leaves the
 * library — `user_category_manga` has no foreign key into `user_library`, so
 * without this the rows outlive the entry and a later re-add silently inherits
 * the old shelves.
 */
export async function clearRefCategories(ref: CatalogRef): Promise<void> {
    const { error } = await supabase
        .from('user_category_manga')
        .delete()
        .eq('source_kind', ref.sourceKind)
        .eq('external_id', ref.externalId);

    if (error && ref.sourceKind === 'engine') {
        const legacy = await supabase.from('user_category_manga').delete().eq('manga_id', Number(ref.externalId));
        if (legacy.error) throw legacy.error;
        return;
    }
    if (error) throw error;
}

/** Replace the set of categories an entry belongs to. */
export async function setRefCategories(ref: CatalogRef, categoryIds: string[]): Promise<void> {
    const userId = await requireUserId();

    await clearRefCategories(ref);

    if (!categoryIds.length) return;

    const rows = categoryIds.map((category_id) => ({
        user_id: userId,
        category_id,
        manga_id: ref.sourceKind === 'engine' ? Number(ref.externalId) : null,
        source_kind: ref.sourceKind,
        external_id: ref.externalId,
    }));

    let { error } = await supabase.from('user_category_manga').insert(rows);
    if (error && ref.sourceKind === 'engine') {
        ({ error } = await supabase
            .from('user_category_manga')
            .insert(
                categoryIds.map((category_id) => ({ user_id: userId, category_id, manga_id: Number(ref.externalId) })),
            ));
    }
    if (error) throw error;
}
