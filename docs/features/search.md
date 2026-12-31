# Search

[`app/[locale]/search/`](../../app/[locale]/search/) searches a [Typesense](https://typesense.org) collection through
`searchDocuments()` from [`services/search/`](../../services/search/), with the clients from
[`@acdh-oeaw/typesense-lib`](https://github.com/acdh-oeaw/typesense-lib). It is a skeleton to build on. In local
development, start Typesense with `docker compose`, see [Local services](../development.md#local-services), and index the sample
documents:

```sh
bun run search:index
```

[`services/search/collection.ts`](../../services/search/collection.ts) defines the collection, with a valibot schema of its
documents and the fields to index. The readme of the package, in `node_modules/@acdh-oeaw/typesense-lib/readme.md`,
describes how to define collections, and search with filters, facets, groups and highlights. It also covers errors, like
those of a failed search, which are not the ones in [`lib/request/errors.ts`](../../lib/request/errors.ts).

The app searches on the server, so that pages render with their results, and the search key stays secret.
[`<HighlightedText>`](../../app/[locale]/search/highlighted-text.tsx) renders highlights with `<mark>`, without the html of
documents.

Each run indexes into a new collection, like `template-app-next_1767225600000`, and then switches an alias to it, so search
keeps working meanwhile. Then it deletes previous collections. Avoid runs that overlap, because each indexes all
documents and only the one that started last takes effect, so a cronjob needs
`concurrencyPolicy: Forbid`. The alias is named after the package, or set with `TYPESENSE_COLLECTION`. Apps and environments
that share a Typesense server need different aliases.

The deployed app and the collection change at different times, so a schema must work with both versions of the app: add
fields and index before deploying code that uses them, and remove fields after deploying code that no longer does.

Deployments index with a cronjob, from `createSearchIndexCronJob()` in [`configs/deployments.ts`](../../configs/deployments.ts),
every night and once after each deployment, so that a new deployment, or one with a new schema, does not wait for the
schedule. The `Dockerfile` bundles [`scripts/search-index.ts`](../../scripts/search-index.ts) for it, because the image only
contains the Next.js server. Until the collection exists, the page says that the search index is not available yet.

[Previews](../deployment.md#previews-of-pull-requests) have their own collection. When a preview is deleted,
`createSearchDeleteCronJob()` deletes the collection and its alias, with
[`scripts/search-delete.ts`](../../scripts/search-delete.ts).

The end-to-end tests index their own documents into a separate alias, with the suffix `-e2e`, in
[`e2e/search.setup.ts`](../../e2e/search.setup.ts), so start Typesense before `bun run test:e2e`.

Deployments use the Typesense server of ACDH, which apps share. The app never needs its admin key. Ask its administrators
for two keys for each environment, limited to the collections of that environment: one to search, for the app, and one to
index, for the cronjob, which the app does not get:

```sh
create_key() {
  curl --fail-with-body "$TYPESENSE_URL/keys" --header "x-typesense-api-key: $ADMIN_KEY" --json "{
    \"description\": \"$1\",
    \"actions\": $2,
    \"collections\": [\"$3\"]
  }"
}

search='["documents:search"]'
index='["collections:list", "collections:create", "collections:delete", "documents:import", "documents:create", "aliases:upsert"]'

create_key "template-app-next production, search" "$search" "template-app-next"
create_key "template-app-next production, index" "$index" "template-app-next(_[0-9]+)?"
create_key "template-app-next development, search" "$search" "template-app-next-development"
create_key "template-app-next development, index" "$index" "template-app-next-development(_[0-9]+)?"

# previews also delete their alias
index_preview="${index%]}, \"aliases:get\", \"aliases:delete\"]"

create_key "template-app-next previews, search" "$search" "template-app-next-pr-[0-9]+"
create_key "template-app-next previews, index" "$index_preview" "template-app-next-pr-[0-9]+(_[0-9]+)?"
```

None of the expressions match collections of another environment. A
prefix like `template-app-next.*` would. Typesense does not limit aliases to collections, so an index key can switch the
alias of any app on the server. Keep it as safe as an admin key.

```sh
gh variable set TYPESENSE_URL --body https://typesense.acdh.oeaw.ac.at
gh secret set TYPESENSE_SEARCH_API_KEY --env production
gh secret set TYPESENSE_SEARCH_API_KEY --env development
gh secret set TYPESENSE_INDEX_API_KEY --env production
gh secret set TYPESENSE_INDEX_API_KEY --env development
gh secret set TYPESENSE_SEARCH_API_KEY --env preview
gh secret set TYPESENSE_INDEX_API_KEY --env preview
```
