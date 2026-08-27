/*
 * Copyright (C) Contributors to the Suwayomi project
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */

import { describe, expect, it } from 'vitest';
import { diffExtensionStores, isValidExtensionStoreUrl } from '@/features/browse/services/ExtensionStores.ts';

const KEIYOUSHI = 'https://raw.githubusercontent.com/keiyoushi/extensions/repo/repo.json';

describe('diffExtensionStores', () => {
    it('reports a newly typed store as an addition', () => {
        expect(diffExtensionStores({ current: [], next: [KEIYOUSHI], removed: [] })).toEqual({
            added: [KEIYOUSHI],
            removed: [],
        });
    });

    it('passes removals straight through', () => {
        expect(diffExtensionStores({ current: [KEIYOUSHI], next: [], removed: [KEIYOUSHI] })).toEqual({
            added: [],
            removed: [KEIYOUSHI],
        });
    });

    it('does not re-add a store that is already registered', () => {
        expect(diffExtensionStores({ current: [KEIYOUSHI], next: [KEIYOUSHI], removed: [] })).toEqual({
            added: [],
            removed: [],
        });
    });

    it('handles a simultaneous add and remove', () => {
        const other = 'https://example.com/repo.json';
        expect(diffExtensionStores({ current: [KEIYOUSHI], next: [other], removed: [KEIYOUSHI] })).toEqual({
            added: [other],
            removed: [KEIYOUSHI],
        });
    });

    it('deduplicates repeated additions so the mutation runs once per store', () => {
        expect(diffExtensionStores({ current: [], next: [KEIYOUSHI, KEIYOUSHI], removed: [] })).toEqual({
            added: [KEIYOUSHI],
            removed: [],
        });
    });

    it('ignores a removal of something that was never registered', () => {
        expect(diffExtensionStores({ current: [], next: [], removed: ['https://example.com/gone.json'] })).toEqual({
            added: [],
            removed: [],
        });
    });
});

describe('isValidExtensionStoreUrl', () => {
    it('accepts the Keiyoushi store index', () => {
        expect(isValidExtensionStoreUrl(KEIYOUSHI)).toBe(true);
    });

    it('accepts a self-hosted https store, which the old GitHub-only regex rejected', () => {
        expect(isValidExtensionStoreUrl('https://extensions.example.com/repo.json')).toBe(true);
    });

    // Extensions are executable code; fetching them over cleartext invites a
    // trivial supply-chain injection.
    it('rejects a plain-http store', () => {
        expect(isValidExtensionStoreUrl('http://extensions.example.com/repo.json')).toBe(false);
    });

    it('rejects a non-http scheme', () => {
        expect(isValidExtensionStoreUrl('file:///etc/passwd')).toBe(false);
    });

    it('rejects a bare host with no scheme', () => {
        expect(isValidExtensionStoreUrl('extensions.example.com/repo.json')).toBe(false);
    });

    it('rejects an empty value', () => {
        expect(isValidExtensionStoreUrl('   ')).toBe(false);
    });

    it('rejects a malformed url', () => {
        expect(isValidExtensionStoreUrl('https://')).toBe(false);
    });
});
