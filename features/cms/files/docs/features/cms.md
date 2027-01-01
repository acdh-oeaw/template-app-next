# CMS

Editors change content at `/admin`, with [`@acdh-oeaw/cms`](https://github.com/acdh-oeaw/cms). Its documentation is in
`node_modules/@acdh-oeaw/cms/docs/`. Content is stored as json files in [`content/`](../../content/), and drafts on
branches of their own. [`lib/cms/config.ts`](../../lib/cms/config.ts) defines the collections, with news as an example,
which [`app/[locale]/news/`](../../app/[locale]/news/) renders.

Entries are translated to the locales of the app. An entry that is not translated to a locale has no page there. The
locale switcher still links to it, so [`not-found.tsx`](../../app/[locale]/news/[id]/not-found.tsx) says that the entry
may not be translated.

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
the pages right away. It is also a push to `main`, which runs the checks and deploys, so that the next version of the
image contains the change. Uploads are commits too, but don't deploy, because of `[skip ci]` in their message: the cms
serves them from the repository, and the next change deploys them.

1. Set `CMS_GITHUB_REPOSITORY` in the `env` of each deployment in [`configs/deployments.ts`](../../configs/deployments.ts).
2. Create an [OAuth app](https://github.com/settings/applications/new) for each deployment, with the callback url
   `<base url>/api/cms/auth/callback`.
3. Create a [fine-grained access token](https://github.com/settings/personal-access-tokens/new) for the repository, with
   write access to its contents.
4. Set the variables and secrets for each environment:

   ```sh
   gh variable set CMS_GITHUB_CLIENT_ID --env production --body <client id>
   gh secret set CMS_GITHUB_CLIENT_SECRET --env production
   gh secret set CMS_GITHUB_TOKEN --env production
   openssl rand -hex 32 | gh secret set CMS_SESSION_SECRET --env production
   ```

5. Publishing commits to `main`, which the [ruleset for deployed branches](../deployment.md#set-up-a-new-app) only allows
   through pull requests. Add the owner of the token to its bypass list.

Collaborators of the repository with the role admin or maintain can publish. Those with the role write can only save
drafts, request reviews, and comment.

- Comments are stored on the branch `cms/comments`, with the name and email address of their authors. Everyone who can
  read the repository can read them, also after they are deleted, because they remain in its history. Don't delete or
  merge the branch, and exclude it from anything that cleans up old branches
- All deployments edit the `main` branch. Changes published in the `development` deployment also reach production, with
  its next deployment
- With `replicas`, only the instance that handles a change shows it right away, unless they share a
  [cache handler](https://nextjs.org/docs/app/api-reference/config/next-config-js/cacheHandlers)
- Uploaded files are stored in the repository too. For many or large files, store them in S3 instead, see
  `node_modules/@acdh-oeaw/cms/docs/layers.md`
