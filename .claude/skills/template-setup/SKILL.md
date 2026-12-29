---
name: template-setup
description: Set up a new app created from this template, by choosing which optional features to keep, naming the app, and replacing the template's defaults. Use when the user starts a new project from the template, or asks to set up or initialize the app.
---

# Set up an app from the template

Run this once, in a new repository created from the template. It adds and removes features, so ask before anything else, and change nothing until the user has answered.

1. Check that this is a fresh copy: the `name` in `package.json` is `@acdh-oeaw/template-app-next`. Otherwise ask whether to continue. Find the commit of the template that the app was created from, as described in step 2 and 3 of the `update-template` skill, and set it as `commit` in `configs/template.json`, once the user has answered the questions below.
2. Ask in one round:
   - Which opt-out features to keep, as a multiple choice of the features with `kind: "opt-out"` in `configs/features.ts`, with their descriptions
   - Which opt-in features to add, as a multiple choice of the features with `kind: "opt-in"`, with their descriptions
   - Which languages the app is in, from the locales in `lib/i18n/locales.ts`, or others
   - The package name, like `@acdh-oeaw/<repository>`
   - The title and description of the app in each locale in `content/*/metadata.json`, whether to keep the ACDH as publisher, with its social links, and the social links of the project itself, if it has any
   - The base urls of production and development, and their Kubernetes namespaces, if they know them yet
   - The Redmine service id of the app, for the labels of its deployments and the imprint, if it has one yet
3. Add each opt-in feature that the user chose, with the `add-feature` skill, and commit each on its own. Add them before removing features, because the patches are made against the full template, and only apply cleanly to it.
4. Delete the other opt-in features, which would otherwise break the app's CI when they no longer apply: their patches in `features/`, their entries in `configs/features.ts`, and their names in the `feature` matrix of the `check` and `e2e` jobs in `.github/workflows/validate.yaml`. Delete `features/` when it is empty. Commit this as one commit.
5. Remove each opt-out feature that the user did not keep, with the `remove-feature` skill, and commit each removal on its own.
6. Set the languages, and commit this as one commit:
   - With several languages, change `locales` and `defaultLocale` in `lib/i18n/locales.ts`, `messages/`, `content/`, the labels of the locale switcher, and the tests, if they differ from the template's. Always keep `messages/en.po`, which has the messages in the code
   - With one language, follow "One language, with a prefix later" in `docs/i18n.md`. Only follow "One language, without i18n routing" when the user asks for it, because it moves every page, and is hard to undo
7. Name the app:
   - `name` in `package.json`, and the project `name` in `docker/compose.yaml` (the repository name), if the file still exists
   - The namespaces, base urls and other names in `configs/deployments.ts`
   - The heading, first line and setup paragraph of `readme.md`, the namespace in `docs/deployment.md`, and the collection names in `docs/features/search.md`
   - `title`, `description` and `manifest` in each `content/*/metadata.json`, `publisher` if the user did not keep the ACDH, and `social` if the project has its own profiles
   - The remaining mentions of `template-app-next`, like the name of the app in the variables of features
8. Set the Redmine service id as the `dev` value of `SERVICE_ID` in `lib/env/schema.ts`, as `SERVICE_ID` in `.env.local`, and in the `env` of the `e2e` job in `.github/workflows/validate.yaml`. Without an id yet, keep the template's, and tell the user to replace it before the first deployment.
9. Delete the template's own files: `TODO.md`, which is the template's backlog, and this skill, `.claude/skills/template-setup/`.
10. Run `bun install`, `bun run i18n:extract`, `bun lint`, `bun check`, `bun test`, `bun run build`, and `bun run test:e2e`.
11. Commit the rest as one commit, like `set up the app`, and tell the user what is left for deployment: the steps in "Set up a new app" in `docs/deployment.md`, and the variables and secrets on the pages of the features they kept in `docs/features/`. Offer to run the `gh` commands, but ask before each that changes GitHub, and never ask for a secret in the chat: the user runs `gh secret set`, which prompts for it.
