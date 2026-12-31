Use Bun instead of Node.js, npm, pnpm or yarn.

- Use `bun install` to install dependencies, and `bun add`/`bun remove` to change them
- Use `bun run <script>` to run `package.json` scripts, and `bunx <package> <command>` instead of `npx`
- Use `bun <file>` instead of `node <file>` or `ts-node <file>`
- Use `bun test` instead of `jest` or `vitest`
- Use `bun check` instead of `tsc --noEmit`
- Use `bun lint` and `bun fmt` instead of `eslint` and `prettier`
- Environment variables from `.env` files are loaded automatically, so don't use `dotenv`
- The `dev` script sets `BUN_OPTIONS=--no-env-file`, so `next dev` loads `.env` files itself and reloads them on change (see https://github.com/oven-sh/bun/issues/47916). After upgrading Next.js, follow the checks in `docs/upgrading.md`

## Translations

next-intl extracts the messages of `t()` into `messages/*.po`, in `next dev` and `next build`. Run `bun run i18n:extract` to update them without either, like after adding or removing messages, then translate the new entries, which have an empty `msgstr`.

## Patched dependencies

Some dependencies are patched via `patchedDependencies` in `package.json`, with patch files in `patches/`.

- To change a dependency, use `bun patch <pkg>`, edit it in `node_modules/`, then `bun patch --commit <pkg>`. Never edit `node_modules/` without committing a patch.
- Patches are pinned to exact versions, so `bun update` keeps patched packages at their version (`kept … (patched, … available)`). To update one, use `bun update --latest <pkg>` or bump its version, then re-create the patch with `bun patch`.

## Local services

Define containers for third-party services in local development, like a Typesense server, in `docker/compose.yaml`, not in the `Dockerfile`, which builds the production image. See `docs/development.md`.

- Services read variables from `.env.local`: run them with `docker compose --env-file .env.local --file docker/compose.yaml up --detach`
- Define variables that a service shares with the app in `lib/env/schema.ts`, or in the `env-schema.ts` of the feature that `lib/env/schema.ts` spreads, so `bun run env:sync` generates them, and reference them as `${NAME:?}`

## Deployment

`.github/workflows/build-deploy.yaml` builds the image, and deploys it with `.github/actions/deploy`, which renders its Helm chart with `helm template` and applies it with `kubectl`, without a Helm release. See `docs/deployment.md`.

- `bun run env:deploy` provides the variables in `lib/env/schema.ts`, so don't list them in the workflow. Set values that differ between deployments, and are not secret, in `configs/deployments.ts`, and others in GitHub. Set `phases` in the metadata of a server variable that is read while prerendering, like `v.metadata({ phases: ["build", "runtime"] })`. The image is public, so the build must not need secrets
- `configs/deployments.ts` is the only configuration of each deployment, including the values of the chart. Add resources that only this app needs, like a cronjob, to `extraResources` there, not to the chart
- Pull requests with the label `preview` are deployed with `createPreviewDeployment()`. When a deployment stores data outside of the cluster, like a search index, add a cronjob with the annotation `acdh.oeaw.ac.at/run-before-delete: "true"` that deletes it, like `createSearchDeleteCronJob()`
- The deploy action, with its chart, only depends on its inputs, so that it can move to a repository that ACDH apps share. Don't read files of the app in it. When adding a value to the chart, add it to `values.schema.json` and to the `Deployment` type, and test it in `configs/deployments.test.ts`

## Testing

Use `bun test` to run tests.

## End-to-end tests

Use `bun run test:e2e` to run the Playwright tests in `e2e/`. Playwright builds the app and starts it on a free port. It only reuses a running server when `E2E_PORT` is set. Start the services of `docker/compose.yaml` that tests need first, like Mailpit for the contact form.

- In CI, the `e2e` job starts all services of `docker/compose.yaml`. Add the variables that a new service references, like `${NAME:?}`, to the `env` of that job in `.github/workflows/validate.yaml`
- Put setup that tests share, like indexing the documents of the search tests, in a `*.setup.ts` file, which the `setup` project runs before the browsers
- Read environment variables with `env` from `e2e/env.ts`, which validates them with the schema of the app, not with `process.env`

Add an end-to-end test for behavior that depends on the browser or the framework, like routing, i18n, focus management, metadata or accessibility. Use `bun test` for logic that runs without them, like utilities and reducers. Test what the app configures and composes, not what its dependencies already guarantee, like keyboard handling in React Aria or date formatting in next-intl: don't unit test a React Aria component that is used as documented, and don't mock Next.js or React Aria to unit test a component. Exceptions:

- A custom widget built from React Aria hooks, whose keyboard handling and focus management are the app's: unit test them with `bun test` and `@react-aria/test-utils`, in a DOM like `happy-dom`. Test how the widget works with the rest of the app, like focus after a navigation, end to end
- A workaround for a bug in a dependency: test the behavior it fixes, so the test fails if an upgrade breaks it

Locate elements by aria role with `getByRole`, not by element name with `locator("h1")`. `bun lint` enforces this with `playwright/no-raw-locators`.

- `cacheComponents` keeps previous pages in the DOM with `display: none` after client navigations. `getByRole` ignores hidden elements, plain locators also match them
- Elements without an aria role, like those in `<head>`, can use `locator()`. Add these selectors to `allowed` in `configs/oxlint/playwright.ts`

### Fixtures

Pages that only the end-to-end tests need, like one that uses a convention no page of the app uses yet, are fixtures in `app/[locale]/e2e/`, named after what they test, like `app/[locale]/e2e/search-params/`. Delete a fixture once a page of the app covers what it tests.

- Each fixture page calls `assertE2eFixture()` from `lib/e2e/fixtures.ts` first, which calls `notFound()` unless `BUILD_TARGET` is `e2e`, which Playwright sets for the build it starts. Other builds, and `next dev`, respond with 404. Not in a layout, because Next.js renders a page even when its layout calls `notFound()`, so its content would be in the response. `bun test` checks that every fixture page calls it
- Fixtures are pages like any other, so `bun check` type checks them and their routes are in the route types. Don't add them to the sitemap or the navigation, or give them metadata, which Next.js resolves even for a page that calls `notFound()`
- Use plain strings, not `t()`, so that they don't need translations, and next-intl doesn't extract them into `messages/*.po`

## Type checking

Use `bun check` to type check the project. It reads `tsconfig.json` and reports the same errors as `tsc`.

- Compiler options are in `configs/typescript.config.json`. `tsconfig.json` extends it and only sets what is resolved relative to the root, like `include`, because Bun, Next.js and editors look for it there
- `bun check src/index.ts` checks one file and what it imports
- `lib` only includes what the `browserslist` targets in `package.json` support, but `bun-types` declares newer globals for the whole project, like `Error.isError`, so `bun check` doesn't report them. Check browser support for APIs in code that can run in the browser
- Route types (`PageProps`, `LayoutProps`) are generated into `.next/types` by `bun run types:generate`, which runs on `bun install`. Our Next.js patch also generates the global `RouteRegistry` for `href()` into `.next/types/navigation.d.ts`, which `next dev` keeps up to date. Don't import route types from `.next/types/routes.d.ts`: `next dev` writes its own copy to `.next/dev/types`, so imported types go stale in development

## Linting

`configs/oxlint/` sets every rule explicitly, with all categories off. `bun test configs` warns about rules that a Bun or plugin upgrade added, and fails when a rule is set by an alias, like `typescript/no-unused-vars` for `no-unused-vars`, which would override the rule's other setting.

- Relative globs in `overrides` resolve against `configs/`. Use `fromRoot()` for paths outside `configs/`, and a glob without a slash, like `*.config.ts`, to match a file name in any directory. Absolute globs don't match files inside `configs/`

`configs/stylelint.config.ts` also sets every rule explicitly, with `null` for rules that are off, and `bun test configs` warns about rules that a stylelint or plugin upgrade added.

## CSS

- Put all CSS in a cascade layer, like `@layer base`, so utilities can override it
- Combine class names with `clsx()` from `clsx/lite`, not with template strings
- Separate primitive tokens (raw values, like `--color-neutral-950`) from semantic tokens (their purpose, like `--color-canvas-text`). Components use semantic tokens only
- Define color tokens that differ between color schemes with `light-dark()`, not with `dark:` variants. Use `dark:` only for what is not a color, like `dark:invert` on a logo. Both follow the `data-color-scheme` attribute on `<html>`, which overrides the system preference

## Pages

- Each page renders its own main landmark with `<MainContent>` from `components/main-content.tsx`, not with `<main>`, because it is the target of the skip link. This includes `not-found`, `error` and `loading` pages. The layout only renders the header and footer
- `lib/navigation/static-pages.ts` lists every page without params as included in the sitemap or excluded, so `bun check` reports a new page until it is added there. The end-to-end tests check every included page, like for accessibility
- Wrap request-time content in its own `<Suspense>`, close to the data, rather than adding `loading.tsx`, so the rest of the page stays in the static shell. Don't add a `loading.tsx` to `app/[locale]/`: it wraps every page in a boundary, so a page that reads uncached data outside `<Suspense>` no longer fails the build, and shows a full-page fallback instead
- Don't add `generateStaticParams` for the param of a detail page, like `[id]`, when its cached content is invalidated with `updateTag()` or `revalidateTag()`: Next.js shows the content from build time again after each invalidation. Without it, the content is still cached. The `locale` param is not affected. See https://github.com/vercel/next.js/pull/101927

## Search params

A page that reads search params defines them in a `search-params.ts` next to its `page.tsx`, which exports `searchParamsCodec`, created with `createSearchParamsCodec()` from `lib/navigation/search-params.ts`. Each search param decodes from the url into a typed value and encodes back, validated with an optional valibot schema of the value, like `searchParam.number(v.pipe(v.number(), v.integer(), v.minValue(1)), { default: 1 })`.

- Our Next.js patch adds the codecs to the `RouteRegistry`, which `next dev` regenerates. `bun check` reports a `search-params.ts` without a valid `searchParamsCodec` export
- `href({ pathname, searchParams })` only accepts `encodeSearchParams()` with that page's codec, like `encodeSearchParams(searchParamsCodec, { page: page + 1 })`. It throws for invalid values, and leaves out defaults, so links are canonical. Pages without the file accept any search params
- Decode the `searchParams` prop, or `useSearchParams()`, with `parseSearchParams()`. Invalid search params fall back to their default, because urls are user input, and unknown ones are ignored. `parseSearchParamsWithIssues()` also returns the issues, like for a hint on the page
- With `cacheComponents`, read `searchParams` inside `<Suspense>`, so the rest of the page stays in the static shell

## React

- Avoid booleans for application state: name the states instead, like `status: "idle" | "loading" | "error"` rather than `isLoading` and `isError`, also when there are only two. Boolean props are fine when they mirror an html attribute or a third-party prop, like `disabled` or `isDisabled`
- Name booleans with an `is` or `has` prefix, like `isDisabled` or `hasError`. Html attributes keep their own names, like `disabled`
- Model state explicitly when it has several related values or meaningful transitions, like loading, success and error: use `useReducer` with a discriminated union rather than several `useState` calls, so impossible states cannot be represented. `useState` is fine for a single independent value
- Use `xstate` only for UI flows that outgrow a reducer, like a multi-step form with guards and async side effects. Ask before adding it as a dependency. Async functions outside components, like `request()`, stay plain code
- Prefer composition over configuration: pass content through `children` or slot props rather than adding config props that switch what a component renders
- Choose the element by behavior, not by looks: a link navigates, a button performs an action. A link can look like a button and a button like a link, by sharing style functions (like `buttonStyles()`) that return class names, not with polymorphic props like `<Button href>` or `as="a"`. Links cannot be disabled, so something that needs a disabled state is a button
- Use a native html element when one fits, like `<button>` or `<details>`. Otherwise use a component from `components/ui/`, or add one there from a React Aria component, see [UI layer](#ui-layer). Only build a custom widget when neither fits, and follow its pattern in the [ARIA Authoring Practices Guide](https://www.w3.org/WAI/ARIA/apg/patterns/), including keyboard handling. Build it from React Aria hooks (`react-aria`, `react-stately`) for the parts they cover, like press or focus handling, and test it as described in [End-to-end tests](#end-to-end-tests)

## UI layer

`components/ui/` holds the components that the app builds its interface from, and is the only place that knows the component library, React Aria. See `docs/ui.md`.

- `bun lint` forbids imports of React Aria outside of `components/ui/`, and imports of Next.js, next-intl, `app/`, `lib/`, `services/` and other `components/` inside. Pass what a component needs, like translated labels, as props
- The exports of these files are the interface that another library would have to implement. Declare their props there, with types of React and the DOM, and only those that the app uses. Don't extend, re-export or infer props from types of React Aria, like `PressEvent`
- Export parts to compose, like `<TextField>`, `<Label>` and `<FieldError>`, rather than one component with props for each part. When several places compose the parts in the same way, add a component for that next to them, and keep the parts exported
- Import from the entrypoint of each component, like `react-aria-components/TextField`, and import a component from its file, without an `index.ts` that exports all of them

## Errors

Throw errors for failures. Only server actions return them, as state, and services return expected outcomes as values (see [Services](#services)). Next.js is built around thrown errors: `notFound()` and `redirect()` throw, error boundaries render `error.tsx`, and an error while prerendering fails the build. `"use cache"` functions cannot return class instances, so not a `Result` wrapper either.

- Define an error class for each failure that a caller may handle, with a literal `name`, like `class SiteMetadataError extends Error { override readonly name = "SiteMetadataError"; }`. Callers narrow with `instanceof`
- Pass the original error as `cause` when wrapping it
- Only catch errors you handle, and rethrow the rest. Handle an expected error where it has a meaning for the user, like an `HttpError` with status 404 for a missing record, which becomes `notFound()`. Let everything else reach the error boundary, or fail the build
- Don't wrap bugs, like an invalid url, in an error class: they throw as they are
- Server actions return expected failures, like invalid form data, as serializable state for `useActionState`, because Next.js hides the message of a thrown error in production. `createServerAction()` does this, see below
- Make http requests with `request()` from `lib/request/request.ts`, not with `fetch`. It throws a subclass of `RequestError` from `lib/request/errors.ts`, like `HttpError` or `TimeoutError`, and handles timeouts, retries and unread response bodies
- `request()` always passes a `signal` to `fetch`, which opts out of the memoization of identical `GET` requests during a render. Wrap a request that several components make in a function with `"use cache"`, or with React's `cache()` for data that must not be cached across requests. `cache()` from outside is not shared with `"use cache"` functions
- Send credentials in headers, like `Authorization`, never in search params, which end up in logs and error messages. If an api only accepts them as search params, redact them where that api is called

## Logging

Log in server code with `logger` from `lib/logging/logger.ts`, not with `console`. See `docs/logging.md`.

- Log values as fields, not in the message, like `logger.warn({ id }, "Record not found")`, so the log collector can filter by them. Log errors as `err`, which includes their `cause`
- Services receive the logger in their dependencies parameter, like other clients
- When adding a secret that could end up in a log record, like a field or header with a token, add its name to `redactedNames` in `lib/logging/sanitize.ts`. It matches whole names, in any case and at any depth, so `token` doesn't cover `accessToken`
- Urls are logged with their search params, like in `onRequestError`. When adding a link with a secret, like an invite or a password reset, redact that search param in `instrumentation.ts`, and make the secret expire or valid only once
- Don't log an error that you rethrow, or that reaches Next.js: `onRequestError` in `instrumentation.ts` logs it. Log an unexpected error that you catch without rethrowing, like `createServerAction()` does, so that no failure goes unlogged
- To investigate a failure in a deployment, query its logs and traces in SigNoz with `SIGNOZ_API_KEY`, see `docs/deployment.md`. Ask the user for the key when it is not set, and never write it to a file of the repository

## Server actions

Create server actions with `createServerAction()` from `lib/server-actions/create-server-action.ts`, in a file with `"use server"`, and use them with `useActionState`, starting from `idleActionState`.

- `schema` validates the form data. Leave it out for actions without input, and the handler receives an empty object. It is created for each request, so that its messages can be translated with `await getExtracted({ locale })`, and checks without a message get a generic translated one. next-intl only extracts messages of a `t` bound to the result of `getExtracted()`, so don't pass `t` around. Invalid input returns `fieldErrors`, keyed by the field name, which `<Form validationErrors>` from `components/ui/form.tsx` shows on the fields. Render `<ActionErrorAlert>` in the form too, which announces them
- Throw an `ActionError` with a translated message for an expected failure. Other errors are logged, and the user sees a generic message
- The error state contains the submitted values, because a form resets after its action. Use them as the `defaultValue` of each field, and list fields like passwords in `omitValues`, so that their values are not sent back
- Server actions are public endpoints, so check authorization in each action, also when only authorized users see the form. Check it in `guard`, which runs before `schema`, so that async checks in the schema, like whether a name is taken, don't run for unauthorized callers. Return what `schema` and `handler` need from the check, like the user, so they receive it in their context instead of loading it again
- Rate limit actions that can be abused, like sign-in or contact forms, with `rateLimit()` from `lib/server-actions/rate-limit.ts` in `guard`, and a limiter created with `createRateLimiter()` at module level. It limits the client address by default, so call it before authorization to slow down guessing passwords, or pass the user id as key after it. Limits by address are off unless `TRUSTED_PROXY_COUNT` is set, which needs the ingress class `traefik-proxy-protocol`, so an action that relies on a limit, like sign-in, needs that class, or a limit by another key, like the account name. See `docs/deployment.md`
- Use the `locale` from the handler's context, which is the locale of the request

## Services

Put business logic in framework-agnostic modules in `services/<feature>/`, like `services/contact/`. Pages and server actions are thin adapters: they read the request, check authorization, validate and translate, call a service, and map its result to the framework, like `notFound()`, `redirect()` or an `ActionError`. `lib/` holds infrastructure, like `request()` or `Mailer`, and framework helpers.

- `bun lint` forbids imports of Next.js, React, next-intl, `server-only`, `app/`, `components/`, `lib/env/` and `lib/server-actions/` in `services/`. Pass configuration and clients, like `env` values or a `Mailer`, as a dependencies parameter, so that tests pass fakes instead of mocking modules
- Services return no user-facing messages, because translating needs the locale. Return data, and translate in the adapter
- Test services with `bun test`

### Errors in services

Return expected outcomes, which the caller decides how to handle, as a discriminated union, like `{ status: "sent" } | { status: "spam" }`. Throw failures, like an unreachable server, or a bug. Map the outcomes with a `switch` in the adapter: `typescript/switch-exhaustiveness-check` and `noImplicitReturns` report each adapter that misses a new outcome.

- Outcomes are plain objects, so that they serialize through `"use cache"`. Name the states, as in React state, rather than returning booleans. `T | null` is fine when "not found" is the only outcome
- Don't add a Result type library. Failures reach an error boundary or `createServerAction()`, which handle them generically, so only the outcomes that callers branch on belong in the return type
- Don't catch a failure to return it as an outcome, unless callers handle it differently from other failures

## Typesense

The search uses `@acdh-oeaw/typesense-lib`, not the official `typesense` client. Before changing a collection, or code that searches or indexes it, read `node_modules/@acdh-oeaw/typesense-lib/AGENTS.md`, which matches the installed version.

## Optional features

`configs/features.ts` lists the optional features that are part of the template, and apps remove those they don't need: follow `.claude/skills/remove-feature/SKILL.md`. The features in `features/` of the template are not, and apps add those they need: follow `.claude/skills/add-feature/SKILL.md`. To set up a new app from the template, which adds and removes features, follow `.claude/skills/template-setup/SKILL.md`. To update an app with later changes of the template, follow `.claude/skills/update-template/SKILL.md`. See `docs/optional-features.md`.

Make a feature part of the template when most apps keep it, and add it to `features/` otherwise, like one that needs infrastructure that few apps use.

- When adding a feature to the template, list it in `configs/features.ts`, and keep its references findable by `bun check`: import its code and env schema, and link to its pages with `href()`, so that deleting its paths leaves type errors. List only what `bun check` cannot find in `steps`. Then remove the feature once on a throwaway branch, to check that the steps are complete
- To create or change a feature in `features/`, run `bun run feature edit <name>`, which adds it to the template, change it like other code, then run `bun run feature save <name>`, which writes it to `features/<name>/` and reverts the changes. Only change the feature in between, because `save` includes every change. Include the variables of its end-to-end tests in the `env` of the `e2e` job in `.github/workflows/validate.yaml`
- Keep edits of existing files small, because each can conflict with changes of an app. Leave out what every app has to set itself, like values in `configs/deployments.ts`, unless the checks need it, and list it in `steps`
- CI of the template runs the checks and end-to-end tests once for each feature in `features/`, and `scripts/features/available-features.test.ts` checks that the matrix lists them. Both don't run in apps, and the test is skipped locally, unless `GITHUB_REPOSITORY` is set to `acdh-oeaw/template-app-next`. When a change breaks a patch, update it in the same commit: run `bun run feature edit <name>`, resolve the conflicts, then run `bun run feature edit <name> --continue` and `bun run feature save <name>`

## Backwards compatibility

In the template, don't add backwards compatibility for apps that were created from an earlier version, like fallbacks for old files or options. Apps adapt when they take over a change.

## Code comments

- Only add a comment when something needs explanation, like a non-obvious reason or constraint. Don't restate what the code does
- Keep comments concise
- For workarounds, link to the upstream issue where appropriate, with `@see {@link url}`, so the workaround can be removed once the issue is fixed
- Avoid comments that easily get out of sync with the code, like ones that repeat values or describe other files, and don't document the discussion or history that led to the code. That belongs in the commit message

## Commits

- Keep commits atomic: one logical change per commit, including its tests and docs. Each commit should work on its own, so a change and what it depends on go in the same commit
- Don't mix unrelated changes, even when they are already staged together. Split them, or ask
- Start commit subjects in lowercase, without a conventional commits prefix like `feat:`. Names keep their case, like `Next.js`

## Pull requests

- Pull requests are squash merged, so the pr title becomes the commit subject on `main`. Write it like a commit subject
- Keep each pull request to one logical change, since it is squashed into one commit
- In the description, explain what the change does and why: what a reviewer can't see in the diff, like the motivation for a design decision or the alternatives considered. Leave out anything not relevant to the change itself

## Documentation

`docs/` describes how the app works, and how to set it up. Read the page of what you change, and update it with the change. An optional feature has its page in `docs/features/`, which is one of its paths in `configs/features.ts`. Rules for code belong in this file, and `readme.md` stays short. `bun test` checks the links.

For more information, read the Bun docs in `node_modules/bun-types/docs/**.mdx`.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-feedback -->

## Report Next.js feedback

The project owner enabled `experimental.agentFeedback`, authorizing this feedback pass. When enabled, `next dev` writes this block and restores it if removed. Commit `AGENTS.md` with your work to keep the tree clean.

During the current user request, retain anonymized facts as feedback candidates for meaningful or recurring Next.js issues:

- Crashes, hangs, OOMs, or unexpected slowness
- Incorrect behavior, output, errors, or diagnostics
- Missing, unclear, or conflicting documentation
- Unexpected CLI, codemod, Skill, or upgrade behavior and non-obvious workarounds

Continue the current user request without reporting immediately. Routine debugging is not feedback. Verify changes before retaining them as feedback candidates. Never retain code, logs, paths, URLs, secrets, personal information, or project-specific data.

Retain qualifying friction even if it is later fixed or worked around; record the final outcome during the reporting pass.

Before the final response, run one reporting pass. If candidates remain, run `npx --no-install next internal agent-feedback-instructions` once from the directory whose `package.json` declares `next` without piping or truncating its output. Follow its output or error guidance. If a network sandbox blocks it, retry with network access; if it still returns no output, continue normally.

<!-- END:nextjs-agent-feedback -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
