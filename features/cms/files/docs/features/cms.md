# CMS

Editors change content at `/admin`, with [`@acdh-oeaw/cms`](https://github.com/acdh-oeaw/cms). Its documentation is in
`node_modules/@acdh-oeaw/cms/docs/`. Content is stored as json files in [`content/`](../../content/), and drafts on
branches of their own. [`lib/cms/config.ts`](../../lib/cms/config.ts) defines the collections, with news as an example,
which [`app/[locale]/news/`](../../app/[locale]/news/) renders.

Entries are translated to the locales of the app. An entry that is not translated to a locale has no page there. The
locale switcher still links to it, so [`not-found.tsx`](../../app/[locale]/news/[id]/not-found.tsx) says that the entry
may not be translated.

[`app/[locale]/news/feed.xml/`](../../app/[locale]/news/feed.xml/route.ts) is an rss feed of the latest news items in
each language, like `/en/news/feed.xml`, with an excerpt of their text. The news pages link to it. To also link to it with
an icon in the footer, add it to `social` in `content/<language>/metadata.json`, with the kind `rss`.

The text of news items can contain images, as an example of a custom block: `figure` in `lib/cms/config.ts` defines its
fields, [`components/rich-text.tsx`](../../components/rich-text.tsx) renders it, and
[`lib/cms/figure-preview.tsx`](../../lib/cms/figure-preview.tsx) shows it in the editor. The form of a block can be
replaced too, see `node_modules/@acdh-oeaw/cms/docs/admin-ui.md`.

After changing the schema, check that the existing content still matches it:

```sh
bun run content:check
```

In local development, content is read from and saved to the working tree, and anyone can sign in. Set
`CMS_STORAGE=github` in `.env.local` to use the storage and sign-in of deployments instead, which publishes to the
repository.

The end-to-end tests edit a copy of the content in the standalone output, and sign in with
[`e2e/github-server.ts`](../../e2e/github-server.ts), which stands in for GitHub.

## Deployment

The build reads the content of the commit, and the container reads and commits it with the GitHub api. Publishing updates
the pages right away. It is also a push to the branch, which runs the checks and deploys, so that the next version of the
image contains the change. Uploads are commits too, but don't deploy, because of `[skip ci]` in their message: the cms
serves them from the repository, and the next change deploys them.

The container accesses GitHub with a [GitHub App](https://docs.github.com/en/apps), which editors also sign in with. Create
one for each deployment, because an app only has one webhook url:

1. Set `CMS_GITHUB_REPOSITORY` in the `env` of each deployment in [`configs/deployments.ts`](../../configs/deployments.ts),
   and `CMS_GITHUB_BRANCH` to the branch that it deploys, unless that is `main`, like `development`.
2. [Create the app](https://github.com/organizations/acdh-oeaw/settings/apps/new) in the organization that owns the
   repository, with:
   - the callback url `<base url>/api/cms/auth/callback`
   - the webhook url `<base url>/api/webhooks/github`, with a secret, like from `openssl rand -hex 32`
   - the repository permission "Contents: Read and write", and the event "Push"
3. In the settings of the app, generate a client secret and a private key, and install the app, only for the repository.
   The installation id is the number at the end of the url of the installation.
4. Set the variables and secrets for each environment:

   ```sh
   gh variable set CMS_GITHUB_APP_ID --env production --body <app id>
   gh variable set CMS_GITHUB_APP_INSTALLATION_ID --env production --body <installation id>
   gh variable set CMS_GITHUB_CLIENT_ID --env production --body <client id>
   gh secret set CMS_GITHUB_APP_PRIVATE_KEY --env production < <private key>.pem
   gh secret set CMS_GITHUB_CLIENT_SECRET --env production
   gh secret set CMS_GITHUB_WEBHOOK_SECRET --env production
   openssl rand -hex 32 | gh secret set CMS_SESSION_SECRET --env production
   ```

5. Publishing commits to the branch, which the [ruleset for deployed branches](../deployment.md#set-up-a-new-app) only
   allows through pull requests. Add the app to its bypass list.

Published content is found by the [search](search.md) after the deployment that publishing starts, because only the job of
the deployment has the key to index. The job reads the content from GitHub, like the app, and also runs every night.

The webhook updates the pages right away when content is pushed to the branch, like by merging a pull request, instead of
with the next deployment.

Collaborators of the repository with the role admin or maintain can publish. Those with the role write can only save
drafts, request reviews, and comment.

- Comments are stored on the branch `cms/comments`, or the one with the prefix of the deployment, with the name and email
  address of their authors. Everyone who can read the repository can read them, also after they are deleted, because they
  remain in its history. Don't delete or merge the branch, and exclude it from anything that cleans up old branches
- Each deployment edits its own branch, and keeps drafts and comments on branches with a prefix of their own, like
  `cms-development/`. Content that is published in the `development` deployment reaches production when `development` is
  merged to `main`
- [Previews](../deployment.md#previews-of-pull-requests) show the content of `main`, not of the pull request. Nobody can
  sign in there, because their urls are not callback urls of an app. They need the variables and secrets too: create an
  app for them without a webhook, with the permission "Contents: Read-only"
- With `replicas`, only the instance that handles a change shows it right away, unless they share a
  [cache handler](https://nextjs.org/docs/app/api-reference/config/next-config-js/cacheHandlers)
- Uploaded files are stored in the repository too. For many or large files, store them in S3 instead, see
  `node_modules/@acdh-oeaw/cms/docs/layers.md`
