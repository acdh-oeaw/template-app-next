# Upgrading

## Updates from the template

Apps are copies of the template, so they don't get its later changes by themselves. Ask an agent to update the app, which
follows the [`update-template` skill](../.claude/skills/update-template/SKILL.md): it lists what changed in the template
since the `commit` in [`configs/template.json`](../configs/template.json), and picks the changes that concern the app. The
setup sets this commit, and each update moves it.

Every commit on `main` of the template is therefore one logical change, which apps can pick or skip.

## Upgrading Next.js

Public variables are inlined with a getter on `compiler.define` in [`next.config.ts`](../next.config.ts), which relies on
two undocumented behaviours. After upgrading, check that:

- `bun run types:generate` (`next typegen`) still succeeds without public variables, i.e. it doesn't read
  `compiler.define`
- editing a public variable in `.env.local` while `bun run dev` is running updates the page without a restart, i.e.
  `next dev` still reads `compiler.define` again when `.env*` files change

Our patch in [`patches/`](../patches/) makes Next.js type generation also write the pages, with their params and the
codecs of their `search-params.ts`, to `.next/types/navigation.d.ts`, which `href()` reads. Re-create it with
`bun patch next` for the new version. `bun check` fails if the patch is missing, because the type tests in
`lib/navigation/navigation.test-d.tsx` use the generated routes. Also check that `bun run dev` adds a page to
`.next/types/navigation.d.ts` (not `.next/dev/types`) when it is added while the server runs.

The `dev` script sets `BUN_OPTIONS=--no-env-file`, so that Next.js, not Bun, loads `.env` files and can reload them.
Remove it once [oven-sh/bun#47916](https://github.com/oven-sh/bun/issues/47916) is fixed.

The `next-*` skills in [`.claude/skills/`](../.claude/skills/) are unmodified copies of the
[skills of Next.js](https://github.com/vercel/next.js/tree/canary/skills) at the installed version. Replace them with
those of the new version:

```sh
version=$(bun -p 'require("next/package.json").version')
git clone --depth 1 --branch "v$version" --filter=blob:none --sparse https://github.com/vercel/next.js.git /tmp/next.js
git -C /tmp/next.js sparse-checkout set skills
for skill in .claude/skills/next-*; do rm -rf "$skill" && cp -r "/tmp/next.js/skills/${skill##*/}" "$skill"; done
rm -rf /tmp/next.js
```

They are excluded from formatting in [`bunfig.toml`](../bunfig.toml), so that they stay identical to upstream.

## Upgrading Playwright

The [`playwright-cli`](../.claude/skills/playwright-cli/SKILL.md) and
[`playwright-trace`](../.claude/skills/playwright-trace/SKILL.md) skills are unmodified copies of skills that Playwright
ships. Replace them with those of the new version:

```sh
for skill in playwright-cli playwright-trace; do
  rm -rf ".claude/skills/$skill" && cp -r "node_modules/playwright-core/lib/tools/skills/$skill" .claude/skills/
done
```

`playwright-cli` uses `bunx playwright cli` when the global `playwright-cli` command is not installed.

## Upgrading React Aria

The [`react-aria` skill](../.claude/skills/react-aria/SKILL.md) is an unmodified copy of the skill that React Aria
publishes. It documents the latest release, not a version, so replace it after upgrading `react-aria-components`:

```sh
rm -rf .claude/skills/react-aria
bun -e '
const base = "https://react-aria.adobe.com/.well-known/skills/";
const { skills } = await (await fetch(`${base}index.json`)).json();
for (const file of skills.find((skill) => skill.name === "react-aria").files) {
  const response = await fetch(`${base}react-aria/${file}`);
  if (!response.ok) throw new Error(`${response.status} ${file}`);
  await Bun.write(`.claude/skills/react-aria/${file}`, response);
}'
```
