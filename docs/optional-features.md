# Optional features

Some features are part of the template, and apps remove those they don't need. Others are not, because few apps use them,
and apps add them.

## Features of the template

[`configs/features.ts`](../configs/features.ts) lists them, like the contact form, with their files, dependencies and
local services. Remove a feature rather than disabling it: ask an agent to remove it, which follows the
[`remove-feature` skill](../.claude/skills/remove-feature/SKILL.md), or follow the steps there by hand. `bun test`
checks that the list matches the repository.

## Features to add

The template has them in `features/`, like Storybook. Ask an agent to add or remove one, which follows the
[`add-feature`](../.claude/skills/add-feature/SKILL.md) or
[`remove-feature` skill](../.claude/skills/remove-feature/SKILL.md), or run:

```sh
bun run feature list
bun run feature add <name>
bun run feature remove <name>
```

[`configs/template.json`](../configs/template.json) has the commit of the template that the app is based on, and the
features that were added. The script fetches that commit, compares the template with and without the feature, and merges
the difference into the app, like `git merge`. So an app only gets conflicts where it changed the same code, and doesn't
need its own copy of `features/`.

The [`update-template` skill](../.claude/skills/update-template/SKILL.md) picks later commits of the template with
`bun run feature pick <hash>...`, which also applies what they change in the features that were added.

### Change a feature

In the template, each feature is a folder in `features/`:

- `feature.json`: the description, and the steps that are left to do after adding it, are written by hand. The
  dependencies, with the version range that the feature was tested with, the scripts and the translations are not
- `files/`: the new files, at their real paths
- `changes.patch`: the edits of files that exist without the feature

Small changes can be made in `files/` directly. Type checking, linting and tests ignore this folder, so for others, or to
update the patch or a dependency, add the feature to the template first:

```sh
bun run feature edit <name>   # adds the feature, merging when its patch does not apply anymore
# after resolving conflicts: bun run feature edit <name> --continue
# change the feature
bun run feature save <name>   # writes the changes to `features/<name>/`, and reverts them
```

`edit` with a new name creates a feature. Then add its name to the matrix of both jobs in
[`.github/workflows/validate.yaml`](../.github/workflows/validate.yaml).

CI of the template runs the checks and end-to-end tests once without these features, and once with each of them. It also
checks that a patch applies exactly, that the features can be combined, and that removing one restores the template.
Nothing reports new versions outside of the version ranges, so raise them by hand.
