---
name: add-feature
description: Add an opt-in feature of the template to the app, like Storybook. Use when the user wants to add, enable or opt in to a feature listed as `opt-in` in `configs/features.ts`, or one that the template offers but the app doesn't have.
---

# Add a feature

Opt-in features are patches in `features/`, with an entry in `configs/features.ts`. `bun run feature apply <name>` applies the patch, installs the dependencies of the feature, deletes the patch, and removes the feature from the CI matrix. The patch replaces the entry with an opt-out entry, so that the `remove-feature` skill can remove the feature again.

1. Read the opt-in features in `configs/features.ts`. If the user named none, list them with their descriptions, and ask.
2. If the feature is missing, because the app was set up without it, copy its entry from `configs/features.ts` and its patch from `features/` of the template, https://github.com/acdh-oeaw/template-app-next, on `main`, and commit them. Add the feature to the `feature` matrix of the `check` and `e2e` jobs in `.github/workflows/validate.yaml`, which `bun run feature apply` removes again.
3. Run `bun run feature apply <name>`, with a clean working tree. When the patch doesn't apply cleanly, it merges, like `git merge`, and fetches the template when the app doesn't have the files that the patch was made from. When it reports conflicts, resolve them, keeping the changes of the app, then run `bun run feature apply <name> --continue`. When it reports that the patch was not applied, nothing has changed, so fix the reason and run it again without `--continue`.
4. Do each of the steps that it prints, which are the `steps` of the feature.
5. Run `bun run env:sync`, and tell the user about new variables in `.env.local` that need values, and about new services in `docker/compose.yaml`.
6. Run `bun lint`, `bun check`, `bun test`, `bun run build` and `bun run test:e2e`, with an unused `PORT`, because Playwright reuses a server that is already listening there.
7. Commit the feature as one commit, like `add Storybook`, and tell the user what is left for deployment, like the variables on the page of the feature in `docs/features/`.
