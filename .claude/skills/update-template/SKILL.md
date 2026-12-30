---
name: update-template
description: Update an app with the changes that its template made since the app was created or last updated, like fixes in shared code, the deploy action or the lint config. Use when the user wants to update, sync or pull changes from the template.
---

# Update from the template

`configs/template.json` has the repository of the template, and the `commit` that the app was last updated to. Each commit on `main` of the template is one logical change, so pick those that concern the app, one by one, instead of merging everything.

1. Check that the working tree is clean, and that this is an app, not the template: the `name` in `package.json` is not `@acdh-oeaw/template-app-next`. Work on a new branch.
2. Fetch the template, without adding a remote. Later commands use the hash, because other fetches replace `FETCH_HEAD`:

   ```sh
   git fetch --no-tags "$(jq -r .repository configs/template.json)" main
   git rev-parse FETCH_HEAD
   ```

3. If `commit` is `null`, find the commit that the app was created from: the one with the same files as the first commit of the app. If nothing matches, ask the user.

   ```sh
   first="$(git rev-list --max-parents=0 HEAD | tail -n 1)"
   git log --format="%H %T" FETCH_HEAD | grep " $(git rev-parse "$first^{tree}")$" | head -n 1 | cut -d " " -f 1
   ```

4. List the new commits, oldest first, with `git log --reverse --stat <commit>..<hash>`, and read the diffs of those that are not obvious. Sort them into:
   - Pick: fixes and improvements of code that the app still has, and changes in `features/<name>/` of features that the app added, which `features` in `configs/template.json` lists
   - Skip: changes that only concern features that the app removed, features in `features/` that it did not add, `TODO.md`, `scripts/features/available-features.test.ts`, or the `template-setup` skill
   - Ask: changes of behavior, conventions, or infrastructure, like a new header, a removed api, or a change that the cluster or GitHub settings must match
5. Show the user the three lists, with a short reason for each commit, and wait for their decision.
6. Pick the commits, oldest first, with `bun run feature pick <hash>...`. It works like `git cherry-pick -x`, but also applies what a commit changes in the features that the app added, and leaves out files that only the template has. It prints changes of their dependencies, scripts, translations and steps, so make those by hand afterwards, except where the app differs on purpose. For conflicts, resolve them, add the files, and run `git cherry-pick --continue`:
   - Keep what the app changed on purpose, like names, content, design and removed features, and take over the fix. Read both sides, and don't resolve with `--ours` or `--theirs` for a whole file of code
   - Files of removed features, and the template's own files that the app deleted, stay deleted: `git rm <file>`
   - For `package.json`, keep the app's dependencies, and take over changed versions. Restore `bun.lock` with `git checkout HEAD -- bun.lock`, and run `bun install`
   - For `messages/*.po`, keep the app's side, and run `bun run i18n:extract`
   - When nothing is left of a commit, use `git cherry-pick --skip`

   When it reports that the template does not have a feature anymore, because it became part of the template, or was removed: update to the commit before that first, and set `commit`. Then remove the name of the feature from `features` in `configs/template.json`, so that it is code of the app, pick that commit, and keep the app's side of the feature. Ask the user whether to keep a feature that the template removed.

   A commit can also apply without conflicts, and still add files, links or steps of a feature that the app removed. Check each picked commit for them, and remove them.

7. Set `commit` in `configs/template.json` to the hash, also when commits were skipped, so that the next update starts there, and commit it, like `update to the template at <short hash>`. List the skipped commits with their reasons in the commit message.
8. Run `bun install`, `bun run env:sync`, `bun run i18n:extract`, `bun lint`, `bun check`, `bun test`, `bun run build`, and `bun run test:e2e`. Translate new messages.
9. Tell the user what changed, what was skipped, and what is left to do by hand, like new variables, secrets or cluster settings. Suggest merging the branch without squashing it, or keeping the hashes in the message, so that `git log` still shows what was picked.
