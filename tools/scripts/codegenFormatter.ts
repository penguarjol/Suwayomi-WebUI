/*
 * Copyright (C) Contributors to the Suwayomi project
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */

import fs from 'fs';
import * as path from 'path';

/**
 * Post-processes the codegen output.
 *
 * Every rewrite here asserts that it applied. This script used to replace the
 * whole `QueryFieldPolicy` block as one literal string, which became a silent
 * no-op the moment the schema gained a field — the generated file then compiled
 * with unused imports and every field policy typed `any`. Failing loudly is the
 * point: a rewrite that no longer matches means the schema moved and this file
 * needs updating.
 */

const resolveGenerated = (file: string) => path.resolve(import.meta.dirname, `../../src/lib/graphql/generated/${file}`);

function replaceOnce(source: string, pattern: RegExp | string, replacement: string, description: string): string {
    const result = source.replace(pattern as RegExp, replacement);
    if (result === source) {
        throw new Error(
            `codegenFormatter: "${description}" did not match. The generated output has changed shape — ` +
                'update tools/scripts/codegenFormatter.ts rather than leaving the rewrite unapplied.',
        );
    }
    return result;
}

/* ******************************************* */
/*                                             */
/*      typescript, typescript-operations      */
/*                                             */
/* ******************************************* */

// Cosmetic and idempotent: a schema with no such hooks is a valid state, so
// this one is not asserted.
const graphqlPath = resolveGenerated('graphql.ts');
fs.writeFileSync(
    graphqlPath,
    fs.readFileSync(graphqlPath, 'utf8').replace(/SubscriptionSubscription/g, 'Subscription'),
);

/* ****************************************** */
/*                                            */
/*      typescript-apollo-client-helpers      */
/*                                            */
/* ****************************************** */

const helpersPath = resolveGenerated('apollo-helpers.ts');
let helpers = fs.readFileSync(helpersPath, 'utf8');

helpers = replaceOnce(
    helpers,
    `import { FieldPolicy, FieldReadFunction, TypePolicies, TypePolicy } from '@apollo/client/cache';`,
    `import {FieldPolicy, FieldReadFunction, Reference, TypePolicies, TypePolicy} from '@apollo/client/cache';
import {
\tGetChaptersMangaQuery, GetDownloadStatusQueryVariables, GetGlobalMetadataQueryVariables,
\tGetMangaScreenQueryVariables, GetSourceBrowseQueryVariables, GetUpdateStatusQueryVariables, GetWebuiUpdateStatusQueryVariables,
} from "@/lib/graphql/generated/graphql.ts";
import {FieldFunctionOptions} from "@apollo/client/cache/inmemory/policies";`,
    'add the imports the narrowed field policies need',
);

/**
 * Codegen types every field policy as `any`. These are the fields whose
 * variables the cache actually reads, so they are narrowed by hand. Keyed by
 * field name and applied individually, so adding a schema field cannot silently
 * disable the whole set.
 */
const NARROWED_QUERY_VARIABLES: Record<string, string> = {
    downloadStatus: 'GetDownloadStatusQueryVariables',
    getWebUIUpdateStatus: 'GetWebuiUpdateStatusQueryVariables',
    libraryUpdateStatus: 'GetUpdateStatusQueryVariables',
    manga: 'GetMangaScreenQueryVariables',
    meta: 'GetGlobalMetadataQueryVariables',
    source: 'GetSourceBrowseQueryVariables',
};

const referencePolicy = (variables: string) =>
    `FieldPolicy<Reference, Reference, Reference, FieldFunctionOptions<${variables}>>` +
    ` | FieldReadFunction<Reference, Reference, FieldFunctionOptions<${variables}>>`;

const NARROWED_QUERY_FIELDS: Record<string, string> = {
    chapters: `FieldPolicy<GetChaptersMangaQuery['chapters']> | FieldReadFunction<GetChaptersMangaQuery['chapters']>`,
    ...Object.fromEntries(
        Object.entries(NARROWED_QUERY_VARIABLES).map(([field, variables]) => [field, referencePolicy(variables)]),
    ),
};

// Scoped to the Query block: `manga`, `meta`, `chapters` and `source` are also
// field names on other types, whose policies must be left alone.
const blockStart = helpers.indexOf('export type QueryFieldPolicy = {');
const blockEnd = helpers.indexOf('};', blockStart);
if (blockStart < 0 || blockEnd < 0) {
    throw new Error('codegenFormatter: could not locate the QueryFieldPolicy block');
}

let queryBlock = helpers.slice(blockStart, blockEnd);
for (const [field, policy] of Object.entries(NARROWED_QUERY_FIELDS)) {
    queryBlock = replaceOnce(
        queryBlock,
        new RegExp(`^(\\t${field}\\?: )FieldPolicy<any> \\| FieldReadFunction<any>,$`, 'm'),
        `$1${policy},`,
        `narrow the Query.${field} field policy`,
    );
}

fs.writeFileSync(helpersPath, helpers.slice(0, blockStart) + queryBlock + helpers.slice(blockEnd));
