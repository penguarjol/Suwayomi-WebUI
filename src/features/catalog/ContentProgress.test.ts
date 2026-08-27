/*
 * Copyright (C) Contributors to the Suwayomi project
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */

import { describe, expect, it } from 'vitest';
import {
    engineProgressRef,
    mergeProgress,
    progressRowToEntry,
    resumePosition,
    toProgressWrite,
    wholeWorkProgressRef,
} from '@/features/catalog/ContentProgress.ts';

describe('engineProgressRef', () => {
    it('describes an engine chapter with string ids, as the RPC expects', () => {
        expect(engineProgressRef(7, 42, 3)).toEqual({
            contentType: 'manga',
            sourceKind: 'engine',
            workExternalId: '7',
            chapterExternalId: '42',
            chapterIndex: 3,
        });
    });

    it('omits the index when the caller has none', () => {
        expect(engineProgressRef(7, 42).chapterIndex).toBeNull();
    });
});

describe('wholeWorkProgressRef', () => {
    it('uses the work id as the chapter id for an undivided format', () => {
        expect(wholeWorkProgressRef({ contentType: 'book', sourceKind: 'gutenberg', externalId: '1342' })).toEqual({
            contentType: 'book',
            sourceKind: 'gutenberg',
            workExternalId: '1342',
            chapterExternalId: '1342',
            chapterIndex: null,
        });
    });
});

describe('toProgressWrite', () => {
    const ref = engineProgressRef(7, 42, 3);

    it('maps a page-based position onto the RPC parameters', () => {
        expect(toProgressWrite(ref, { page: 12, isRead: false })).toEqual({
            p_content_type: 'manga',
            p_source_kind: 'engine',
            p_work_external_id: '7',
            p_chapter_external_id: '42',
            p_chapter_index: 3,
            p_last_page_read: 12,
            p_is_read: false,
            p_locator: null,
        });
    });

    it('maps a text locator instead of a page for reflowable content', () => {
        const bookRef = {
            contentType: 'book' as const,
            sourceKind: 'gutenberg' as const,
            workExternalId: '1342',
            chapterExternalId: '1342',
            chapterIndex: null,
        };

        const write = toProgressWrite(bookRef, { locator: 'epubcfi(/6/14!/4/2/12)', isRead: false });
        expect(write.p_locator).toBe('epubcfi(/6/14!/4/2/12)');
        expect(write.p_last_page_read).toBe(0);
    });

    it('carries both when a text reader also knows a page number', () => {
        const write = toProgressWrite(ref, { page: 4, locator: 'cfi', isRead: true });
        expect(write.p_last_page_read).toBe(4);
        expect(write.p_locator).toBe('cfi');
        expect(write.p_is_read).toBe(true);
    });

    it('clamps a negative page to zero rather than writing a nonsense position', () => {
        expect(toProgressWrite(ref, { page: -3, isRead: false }).p_last_page_read).toBe(0);
    });

    it('rounds a fractional page, since text readers can produce one', () => {
        expect(toProgressWrite(ref, { page: 7.8, isRead: false }).p_last_page_read).toBe(8);
    });

    it('treats a missing position as page zero, not undefined', () => {
        expect(toProgressWrite(ref, { isRead: true }).p_last_page_read).toBe(0);
    });
});

describe('progressRowToEntry', () => {
    it('reads a generalized row', () => {
        const entry = progressRowToEntry({
            content_type: 'book',
            source_kind: 'gutenberg',
            work_external_id: '1342',
            chapter_external_id: '1342',
            last_page_read: 5,
            is_read: false,
            locator: 'cfi',
            updated_at: '2026-08-27T12:00:00Z',
        });

        expect(entry).toMatchObject({
            ref: { contentType: 'book', sourceKind: 'gutenberg', externalId: '1342' },
            chapterExternalId: '1342',
            lastPageRead: 5,
            isRead: false,
            locator: 'cfi',
        });
    });

    it('reads a legacy engine row that has only integer ids', () => {
        const entry = progressRowToEntry({
            manga_id: 7,
            chapter_id: 42,
            last_page_read: 3,
            is_read: true,
            updated_at: '2026-08-27T12:00:00Z',
        });

        expect(entry?.ref).toEqual({ contentType: 'manga', sourceKind: 'engine', externalId: '7' });
        expect(entry?.chapterExternalId).toBe('42');
        expect(entry?.isRead).toBe(true);
    });

    it('returns null for a row with no identifiable chapter', () => {
        expect(progressRowToEntry({ last_page_read: 1, is_read: false })).toBeNull();
    });

    it('defaults a missing page to zero and a missing locator to null', () => {
        const entry = progressRowToEntry({ manga_id: 1, chapter_id: 2 });
        expect(entry?.lastPageRead).toBe(0);
        expect(entry?.locator).toBeNull();
    });

    it('exposes the update time as unix seconds for history ordering', () => {
        const entry = progressRowToEntry({ manga_id: 1, chapter_id: 2, updated_at: '2026-08-27T12:00:00Z' });
        expect(entry?.updatedUnix).toBe(Math.floor(Date.parse('2026-08-27T12:00:00Z') / 1000));
    });

    it('tolerates a missing or unparseable timestamp', () => {
        expect(progressRowToEntry({ manga_id: 1, chapter_id: 2 })?.updatedUnix).toBe(0);
        expect(progressRowToEntry({ manga_id: 1, chapter_id: 2, updated_at: 'nope' })?.updatedUnix).toBe(0);
    });
});

describe('mergeProgress', () => {
    it('keeps the furthest page, so a re-read cannot rewind progress', () => {
        expect(mergeProgress({ lastPageRead: 10, isRead: false }, { lastPageRead: 4, isRead: false })).toEqual({
            lastPageRead: 10,
            isRead: false,
            locator: null,
        });
    });

    it('never un-reads a chapter', () => {
        expect(mergeProgress({ lastPageRead: 10, isRead: true }, { lastPageRead: 12, isRead: false }).isRead).toBe(
            true,
        );
    });

    it('takes the incoming locator when there is one', () => {
        expect(
            mergeProgress({ lastPageRead: 0, isRead: false }, { lastPageRead: 1, isRead: false, locator: 'b' }).locator,
        ).toBe('b');
    });

    it('keeps the existing locator when the incoming write has none', () => {
        expect(
            mergeProgress({ lastPageRead: 0, isRead: false, locator: 'a' }, { lastPageRead: 1, isRead: false }).locator,
        ).toBe('a');
    });

    it('matches the RPC upsert semantics it mirrors', () => {
        // The optimistic client merge and the SQL `on conflict` clause must agree,
        // or the UI briefly shows a value the database will not keep.
        const merged = mergeProgress(
            { lastPageRead: 9, isRead: true, locator: 'a' },
            { lastPageRead: 3, isRead: false },
        );
        expect(merged).toEqual({ lastPageRead: 9, isRead: true, locator: 'a' });
    });
});

describe('resumePosition', () => {
    it('prefers the locator for reflowable content', () => {
        expect(resumePosition('book', { lastPageRead: 4, isRead: false, locator: 'cfi' })).toEqual({
            kind: 'locator',
            value: 'cfi',
        });
    });

    it('falls back to the page when a text item has no locator yet', () => {
        expect(resumePosition('book', { lastPageRead: 4, isRead: false })).toEqual({ kind: 'page', value: 4 });
    });

    it('always uses the page for image content, even if a locator leaked in', () => {
        expect(resumePosition('manga', { lastPageRead: 4, isRead: false, locator: 'cfi' })).toEqual({
            kind: 'page',
            value: 4,
        });
    });

    it('restarts a finished chapter from the beginning', () => {
        expect(resumePosition('manga', { lastPageRead: 20, isRead: true })).toEqual({ kind: 'page', value: 0 });
    });
});
