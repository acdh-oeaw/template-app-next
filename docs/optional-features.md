# Optional features

[`configs/features.ts`](../configs/features.ts) lists the optional features.

- **Opt-out features** are in the template, like the contact form, and are listed with their files, dependencies and
  local services. Remove a feature rather than disabling it: ask an agent to remove it, which follows the
  [`remove-feature` skill](../.claude/skills/remove-feature/SKILL.md), or follow the steps there by hand. `bun test`
  checks that the list matches the repository.
- **Opt-in features** are patches in [`features/`](../features/), like Storybook. Ask an agent to add one, which
  follows the [`add-feature` skill](../.claude/skills/add-feature/SKILL.md), or run `bun run feature apply <name>`. The
  patch leaves out `package.json`, `bun.lock` and `messages/`, which change too often: applying it installs the
  dependencies of the feature with `bun add`, and extracts its messages, with the `translations` of its entry. It also
  turns the feature into an opt-out feature, so that it can be removed again. A dependency can have a version range, like
  `@acdh-oeaw/cms@^0.4.0`, so that a new version does not break the patch. Nothing reports new versions outside of the
  range, so raise it by hand.

CI of the template runs the checks and end-to-end tests once without opt-in features, and once with each of them, so that
a change that breaks a patch fails. CI of apps ignores the patches, so an app can keep them to add a feature later. To
change a patch, like to resolve its conflicts:

```sh
bun run feature edit <name>   # applies the patch, merging when it doesn't apply cleanly
# resolve the conflicts, then: bun run feature edit <name> --continue
# change the feature
bun run feature save <name>   # writes the patch, and reverts the changes
```
