/*
 * Copyright (C) Contributors to the Suwayomi project
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */

import gql from 'graphql-tag';

export const ADD_EXTENSION_STORE = gql`
    mutation ADD_EXTENSION_STORE($indexUrl: String!) {
        addExtensionStore(input: { indexUrl: $indexUrl }) {
            extensionStore {
                indexUrl
                name
                badgeLabel
                isLegacy
            }
        }
    }
`;

export const REMOVE_EXTENSION_STORE = gql`
    mutation REMOVE_EXTENSION_STORE($indexUrl: String!) {
        removeExtensionStore(input: { indexUrl: $indexUrl }) {
            extensionStore {
                indexUrl
            }
        }
    }
`;
