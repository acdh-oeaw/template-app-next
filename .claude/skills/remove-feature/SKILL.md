---
name: remove-feature
description: Remove an optional feature from the app, like the contact form or Storybook. Use when the user wants to remove, drop or opt out of a feature listed in `configs/features.ts`, or in `features` in `configs/template.json`.
---

# Remove a feature

Remove a feature's code rather than adding a flag to disable it. If the user named no feature, list those in `configs/features.ts` with their descriptions, and those in `features` in `configs/template.json`, and ask.

## Features that the app added

`features` in `configs/template.json` lists them.

1. Run `bun run feature remove <name>`, with a clean working tree. It merges the difference between the template with and without the feature into the app, and removes its dependencies and scripts.
2. When it reports conflicts, the app changed the code of the feature, or code next to it. Delete files that only the feature uses, and keep the other changes of the app. Ask before deleting content that the app wrote, like news items. Add the files with `git add`, then run `bun run feature remove <name> --continue`.
3. Remove what the app added for the feature, like more collections of a CMS, values in `configs/deployments.ts`, or generated files like `.storybook/storybook.lock`. Run `bun check`, and search the repository for the remaining mentions of the feature, its dependencies and its variables. If the app uses one of the removed dependencies itself, add it again.
4. Continue with step 9 below.

## Features of the template

`configs/features.ts` lists them. Deleting the paths of a feature leaves errors at the remaining references, so the checks find most of what to change.

1. Read the feature in `configs/features.ts`.
2. Delete its `paths`, and its entry in `configs/features.ts`.
3. Run `bun check`, and remove each reference it reports, like an env spread in `lib/env/schema.ts`. Remove references, don't stub them. Fix these first: `bun install`, `bun remove` and `bun run types:generate` load `next.config.ts`, which fails while `lib/env/schema.ts` imports a deleted file.
4. Run `bun run types:generate`, so that the route types no longer contain the removed pages, and run `bun check` again, which now reports links to them, like a navigation item or an entry in `lib/navigation/static-pages.ts`.
5. Remove its `dependencies` with `bun remove`.
6. Remove its `composeServices` from `docker/compose.yaml`. Delete the file when no service remains.
7. Do each of the feature's `steps`.
8. Search the repository for the remaining mentions of its paths, dependencies, services and variables, like in `AGENTS.md`, `readme.md`, `docs/`, `TODO.md` and `.github/`. Remove the ones that only concern this feature, and reword the ones that use it as an example. Keep conventions that other code can use, like the lint rules for `services/`.
9. Remove its variables from `.env.local`, which `bun run env:sync` adds but never removes.
10. Run `bun run i18n:extract`, which removes the feature's messages from `messages/*.po`.
11. Run `bun lint`, `bun test`, `bun run build` and `bun run test:e2e`.
12. Commit the removal as one commit, like `remove the contact form`.
