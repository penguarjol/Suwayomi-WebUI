/*
 * Copyright (C) Contributors to the Suwayomi project
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */

import gql from 'graphql-tag';

// Replaces the removed `settings.extensionRepos`: engine 2.3.2243 moved
// extension sources out of server settings into their own Extension Store type,
// keyed by indexUrl (there is no numeric id).
export const GET_EXTENSION_STORES = gql`
    query GET_EXTENSION_STORES {
        extensionStores {
            nodes {
                indexUrl
                name
                badgeLabel
                isLegacy
                contactWebsite
                contactDiscord
            }
            totalCount
        }
    }
`;
