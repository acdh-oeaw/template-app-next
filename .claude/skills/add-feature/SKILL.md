---
name: add-feature
description: Add an optional feature of the template to the app, like Storybook. Use when the user wants to add, enable or opt in to a feature that the template offers but the app doesn't have.
---

# Add a feature

The template has the features that apps can add. `bun run feature add <name>` merges the difference between the template with and without the feature into the app, adds its dependencies, scripts and translations, and records it in `configs/template.json`.

1. Check that `commit` in `configs/template.json` is set. If it is `null`, find it as described in step 2 and 3 of the `update-template` skill, set it, and commit that.
2. Run `bun run feature list`. If the user named no feature, show the list, and ask. If a feature is missing there, the template added it later, so update the app with the `update-template` skill first. A feature that is in `configs/features.ts` of the template, but was removed from the app, is not in the list: take it from the template by hand.
3. Run `bun run feature add <name>`, with a clean working tree. When it reports conflicts, resolve them, keeping the changes of the app, add the files with `git add`, then run `bun run feature add <name> --continue`. When it reports that nothing was changed, fix the reason, and run it again without `--continue`.
4. The template can differ from the app where git reports no conflict, like when the app removed a feature, a page or a language that the new code uses. Read the diff, and adapt the new code to the app.
5. Do each of the steps that it prints.
6. Run `bun run env:sync`, and tell the user about new variables in `.env.local` that need values, and about new services in `docker/compose.yaml`.
7. Translate new messages in languages that the template doesn't have, which have an empty `msgstr`.
8. Run `bun lint`, `bun check`, `bun test`, `bun run build` and `bun run test:e2e`.
9. Commit the feature as one commit, like `add Storybook`, and tell the user what is left for deployment, like the variables on the page of the feature in `docs/features/`.
