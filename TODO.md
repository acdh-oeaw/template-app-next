# TODO

## Next up

- [x] Site metadata
  - [x] Localized `generateMetadata` in `app/[locale]/layout.tsx` (title template, description, `metadataBase`)
  - [x] `manifest.ts`
  - [x] `robots.ts`, `sitemap.ts`
  - [x] JSON-LD (`WebSite`, with social links as `sameAs`)
  - [x] Validate `content/*/metadata.json`
  - [x] OpenGraph images, from a route handler in `app/[locale]/og-image/`, not `opengraph-image.tsx`
- [ ] Not-found behavior (measured on Next.js 16.5.0 production builds)
  - [ ] `notFound()` in a page or layout is not server-rendered: 404 with an empty `__next_error__` shell (no `lang`,
        title or landmarks), and the localized `not-found.tsx` only renders client-side
        (https://github.com/vercel/next.js/issues/99287). A fix is proposed in
        https://github.com/vercel/next.js/pull/100648, but it leaves fallback-param routes (params not returned by
        `generateStaticParams`) unchanged with `cacheComponents`
  - [ ] `notFound()` for params not returned by `generateStaticParams` responds with 200 and the empty shell, on every
        request (on 16.4.5, 404 once cached). https://github.com/vercel/next.js/issues/98518 was closed by a bot for
        lacking a reproduction
  - [ ] Unmatched urls below a locale prefix render `global-not-found.tsx` in the default locale, also for
        `/de/does-not-exist`. Localizing it needs the locale from a request header, but `headers()` there makes every
        route partially prerendered, also inside `<Suspense>` or in `generateMetadata`. The alternative, a `[...rest]`
        catch-all calling `notFound()`, gets the empty shell above and interferes with parallel routes
  - [ ] Invalid locales the proxy skips, like `/x.png`, render Next's unstyled default 404, because `notFound()` in the
        root layout does not use `global-not-found.tsx` (https://github.com/vercel/next.js/issues/86095, closed as a
        duplicate of https://github.com/vercel/next.js/issues/85446). Workaround:
        a root `app/not-found.tsx` with its own `<html>` instead of `global-not-found.tsx`, but still client-rendered
- [x] Playwright setup
  - [x] Accessibility checks with `axe-core`
  - [ ] Screen reader tests with `guidepup`
  - [ ] Mock upstream apis, once the app reads from one, to test error states: point the api base url at a small Bun mock
        server with an env variable, so it works for `next build` and at request time; `page.route()` for browser
        requests; unit tests for mapping errors to ui. Not `experimental.testProxy`: undocumented, no new features
        since 2024, only mocks request-time fetches (not prerendered or `"use cache"` data), and makes the server send
        requests to whatever port a test header names
- [x] End-to-end test for sending a contact message: run Mailpit as a service container in the `e2e` job, and check
      the message with its api. Locally, this needs `docker compose up` before `bun run test:e2e`
- [ ] A server bound to a loopback ip, like `next start -H 127.0.0.1` or `HOSTNAME=127.0.0.1`, redirects every page in a
      loop, like `/en/about` to `/en/en-GB/about`. `request.nextUrl` turns loopback ips into `localhost`, so the router
      treats the proxy's rewrite as external, and proxies it back to the server, whose proxy redirects the internal
      path. Behind a reverse proxy that sets `x-forwarded-proto: https`, it responds with 500 instead. The Docker image
      binds `0.0.0.0` and is not affected. Remove the comment in the `Dockerfile` once
      https://github.com/vercel/next.js/issues/94745 is fixed
- [ ] Search: iterate on the Typesense skeleton in `services/search/` and `lib/typesense/`
  - [x] Index in deployments with a cronjob, in `extraResources` of `configs/deployments.ts`, with the script bundled in the `Dockerfile`, and
        `TYPESENSE_INDEX_API_KEY` only for the cronjob
  - [ ] Index the app's data instead of sample documents
  - [x] Typesense client: collections defined with `defineCollection()` from a document schema and the paths of
        indexed fields, a search, index and admin client, a filter builder, and highlights as segments
  - [ ] Curation sets in the admin client, like synonym sets, with typed rules: a query, documents to include at
        positions, and documents to exclude. First check how they interact with `pinnedHits` and `enable_overrides`,
        which neither overrode nor turned off a matching rule in Typesense 30.2
  - [ ] Vector search, once an app needs semantic or "similar documents" search: embedding fields in
        `defineCollection()`, `vector_query` and `vector_distance` in the search client. Automatic embeddings with a
        model add fields to hits that are not in the input documents, and need memory and model downloads in deployment
  - [ ] Decide on joins with Typesense references. Postponed: a reference points to the collection behind an alias when
        documents are indexed, so switching aliases needs the referencing collections indexed again, in order, and the
        shape of joined documents depends on the query. viecpro-frontend and thomas-bernhard-online only use joins to
        shape results, which copied fields, grouped searches and searches by id cover, as `readme.md` describes.
        Revisit when an app has large shared records that change often
  - [ ] Extract the Typesense client in `lib/typesense/` into its own package and repository, once the template is
        finished. It is framework-agnostic, and apps without the template could use it, like viecpro-frontend,
        dariah-campus and thomas-bernhard-online. Its tests could run against several Typesense versions in CI
    - The template keeps what needs Next.js, React or its env: `get-typesense-search-client.ts`,
      `<HighlightedText>`, `services/search/`, the indexing script and the end-to-end tests
    - Decide where it lives, and how apps install it: npm or a GitHub dependency. The template installs only versions
      that are at least a day old, so each release waits a day, unless the package is excluded
    - Decide on `request()` and its error classes, which the client uses: a copy in the package, or a package of their
      own, which the template and other packages share. This affects apps beyond search, because callers narrow errors
      with `instanceof`
  - [ ] Facets and filters with `client.facetedSearch()` in an example app with sample letters, in the repository of
        the extracted client: `sender` and `language` in `or` mode, `year` with ranges, `tags` in `and` mode, as search
        params validated with the field lists of the collection, like `v.picklist(collection.sortFields)`. Generate the
        letters with faker and a fixed seed, so that tests can check exact counts. The template's search page keeps
        searching titles and bodies
  - [ ] A script that drafts `defineCollection()` from the schema of a live collection, for apps that don't own their
        indexing, like thomas-bernhard-online. Typesense only lists indexed fields, and not what valibot checks, like
        integers or picklists, so the draft needs editing. Once such an app moves to the template
  - [ ] `bun run search:keys`, which creates the api keys of an environment with the admin client, instead of the
        `curl` commands in `readme.md`
  - [x] End-to-end test with Typesense as a service container in the `e2e` job, like for Mailpit
  - [ ] Generate larger collections for the end-to-end tests with faker, once tests need one, like for facets, filters,
        highlighting or sorting. Fix the seed, so that the documents are the same in every run, and keep a few
        hand-written documents with predictable results next to the generated ones. A dev dependency of the search
        feature, used only in `e2e/`
- [ ] Browser e2e test for the not-found and error pages in `e2e/errors.test.ts` (curl only sees status codes, because
      of the client-rendered shell)
  - [x] `/en/does-not-exist`: 404 with `global-not-found.tsx`, server-rendered
  - [x] A page calling `notFound()`: 404 with the localized `app/[locale]/not-found.tsx`, with a fixture in
        `app/[locale]/e2e/not-found/`. Server rendering is an expected failure (`test.fail()`)
    - [x] Applies the stored color scheme: the empty shell has no `ColorSchemeScript`, so only its effect sets it
  - [ ] Invalid locale, e.g. `/x.png`: 404 with our not-found page, not Next's default not-found page. Always renders
        in the default locale, also for German visitors. Currently renders Next's default page, without our styles or
        `ColorSchemeScript`, so it ignores the stored color scheme. Tested as expected failures (`test.fail()`)
  - [x] `/en-GB`: redirected to `/en/en-GB` by the proxy, then 404
  - [x] Error page and `ErrorBoundary`, with fixtures in `app/[locale]/e2e/error*/`. Request-time errors with
        `cacheComponents` are inside `<Suspense>`, so they respond with 200 and only render the error ui after
        hydration: React error boundaries don't run during server rendering
  - [ ] `global-error.tsx` has no e2e test: the root layout is prerendered, so only its client components can throw,
        which needs a fixture in the layout
    - [ ] Applies the stored color scheme, because it renders `<html>` on the client
- [x] Browser e2e test for light and dark mode, with Playwright's `colorScheme` option
- [x] Browser e2e test for canonical urls: content must only be reachable under the language prefix (`/en/*`), never
      under the internal locale (`/en-GB/*`) that the proxy rewrites to. Currently `/en-GB/*` redirects to
      `/en/en-GB/*`, also for RSC requests. Pages using `createPageMetadata()` emit a matching `<link rel="canonical">`.
- [ ] Remove `lib/browser/defer-message-port-messages-in-bfcache.ts` once Firefox fixes
      https://bugzilla.mozilla.org/show_bug.cgi?id=2077455. Playwright cannot test bfcache restores, so check manually in
      a production build: leave the site with a mouse click on a React Aria link, go back, then follow a client link
- [ ] Opt-in feature: content managed with [`@acdh-oeaw/cms`](https://github.com/acdh-oeaw/cms), in a pull request of its
      own, once the package supports translated content
  - [ ] Point to the notes for agents that the package ships, as its readme recommends, in a section of `AGENTS.md`:
        "Before changing content, its schema, or code which reads it, read `node_modules/@acdh-oeaw/cms/agents.md`"
  - [ ] The admin at `app/(admin)/admin/`, with its own root layout next to `app/[locale]/`, and the route handlers
  - [ ] `proxy.ts` runs the proxies of next-intl and the cms, and skips `/media`. The one of the cms must run for all
        pages, because it ends previews for users who lost access. `next.config.ts` wraps the config with `withCms()`
  - [ ] Sample content: a news list and a detail page, without `generateStaticParams`, as `AGENTS.md` describes
  - [ ] Keep the content in the repository of the app, so that publishing, which commits to `main`, also deploys.
        Otherwise a restarted container shows prerendered pages from the build again, like lists. The build reads the
        content from its checkout, so it needs no secrets. The cms must be allowed to push to a protected `main`
  - [ ] Decide: images in the repository, or in S3 with imgproxy. Sign-in with GitHub, which every editor then needs an
        account for, or a provider for ÖAW accounts in the package. Access to GitHub with a GitHub App, or a token
  - [ ] End-to-end test that publishes a change, and checks that the first request shows it. The development sign-in is
        refused in production builds, so create a session with `cms.getAuth().setSession()` instead

## Missing

- [x] README
  - [x] Point to `lib/env/schema.ts` as the place where environment variables are defined, and to `bun run env:sync`
- [ ] CI workflows
  - [x] Validate
  - [x] Build and deploy
  - [ ] Deploy to the ACDH cluster once, which the workflow has not done yet. The namespace for development exists.
        Uninstall the Helm release of the previous workflow first: the selector of its deployment cannot be changed, and
        its ingress claims the same host
  - [ ] Extract `.github/actions/build-image` and `.github/actions/deploy` into a shared repository, once they are stable.
        Move the tests of the chart from `configs/deployments.test.ts` with it, and generate the `Deployment` type from
        `values.schema.json`
  - [ ] `KUBE_CONFIG` belongs to a shared GitHub Actions user, which is added to the Rancher project of each app that
        deploys from GitHub. Rancher manages permissions per project, not per namespace. The token is rotated daily and
        valid for 48 hours, so a compromised workflow of any repository can reach the projects of every such app for up
        to two days. Ask the cluster admins about a service account for each project, or GitHub OIDC tokens
  - [ ] Preview deployments of pull requests, in the namespace of development, with a name like `frontend-pr-1`. Delete
        their resources by label when the pull request is closed, also volumes and Typesense collections, and their images
- [ ] `test` script and test setup
- [ ] App shell: `components/header.tsx`, `components/footer.tsx`, rendered in `app/[locale]/layout.tsx`
  - [x] Navigation
  - [x] Mobile navigation: the menu button goes inside the navigation landmark, so it is found when navigating by
        landmarks
  - [x] Navigation menus (nested items): add a `kind` to `NavigationItem`
  - [x] `IconButton` component, once there is a first icon button: requires an accessible name, hides the icon from
        screen readers, and uses a `touch-area` utility, which enlarges the hit area with a pseudo-element
  - [x] Locale switcher
  - [x] Footer: link to the accessibility declaration, social links from `getSiteMetadata()`
  - [x] Color scheme switcher in `components/color-scheme/`
  - [ ] Browser e2e test for client navigation with `instant()` from `@next/playwright`, once there are links and dynamic
        content. Pair positive assertions with a negative one like `toHaveCount(0)`, because nothing is held back when
        the testing API is missing
    - [x] Enable `experimental.exposeTestingApiInProductionBuild` for test builds only, with `BUILD_TARGET=e2e` in
          `lib/env/schema.ts`, set in Playwright's `webServer.env` and never in the `Dockerfile`
    - [x] `e2e/instant-navigation.test.ts` with positive assertions for the existing pages
    - [ ] Negative assertions, once a page has request-time content
- [ ] Focus management and announcements after client navigation. Next.js has no API to choose where focus goes, or
      what screen readers announce, after a navigation. A locale switch replaces the root layout and drops focus to
      `<body>`, which the locale switcher works around with module state. Design the API we wish existed upstream, and
      carry it as a local patch until it is merged
  - [ ] Research: current Next.js behaviour (route announcer, scroll and focus handling, layout boundaries), other
        routers (React Router, TanStack Router, SvelteKit, Astro view transitions), and recommendations (the Fable
        Tech Labs user testing of client routing by Marcy Sutton)
  - [ ] Cases: link to a new page, same-page hash or search param change, back and forward, a navigation from a control
        that should keep focus (like a locale or filter switcher), form submission, not-found and error pages
  - [ ] API design, write it up before building it, and consider proposing it upstream
  - [ ] Implement as a patch, replace the workaround in `components/locale-switcher/`, and add e2e tests
- [ ] Pages
  - [x] Imprint, from the ACDH imprint service
  - [ ] Accessibility declaration
- [ ] Text typed into a React Aria `TextField` before hydration seems to be lost (seen once in the server action e2e
      tests, which now wait for hydration). Reproduce on a slow connection, and check whether it affects other fields
- [ ] Devcontainer, issue templates

## Maybe

- [ ] Review the oxlint setup in `dariah-eric/dariah-website` (`configs/oxlint/*`) and decide what to copy, including
      the `nextjs` and `jsx-a11y` plugins
- [ ] Review the stylelint setup in `dariah-eric/dariah-website` and decide what to copy
- [ ] Scope messages passed to `NextIntlClientProvider` once there are client components. Keep the messages of
      `components/error/`, because error boundaries are client components
- [ ] Re-check Tailwind CSS source detection in the Docker build once the template has more code: the `.dockerignore`
      allowlist excludes `.gitignore`, which is fine since Tailwind v4.1.6 ignores `.next/` by default
      (tailwindlabs/tailwindcss#17892), but compare build time and CSS output with and without `.gitignore`
- [ ] Typed navigation: reimplement the ideas from `dariah-website` (Next.js patch plus `lib/navigation/*`) from
      scratch rather than copying
  - [x] `href()` helper
  - [x] `search-params.ts` convention
  - [x] Derive the static pages in `app/sitemap.ts` from typed routes, or type check the list against `AppRoutes` from
        `.next/types/routes.d.ts`, so that new pages cannot be forgotten
  - [ ] Links from a headless cms, once there is one: store a route and its params, like
        `{ pathname: "/posts/[id]", params: { id } }`, not a url, validate them with a valibot schema of the known
        routes, and pass them to `href()`. The route names need a runtime list, type checked against `Route` (could be
        shared with the sitemap). Matching cms pathnames against routes (`parseHref()`) only if the cms cannot store routes
  - [ ] Investigate moving the generic parts into a package, so that apps no longer carry their tests. Wait until the API
        has been stable in one or two apps, because a package puts every change behind a release
    - Generic: `search-params.ts`, `href.ts` (except the `Routes` alias, which sets the root param, and the brand
      texts, which name the module) and `get-aria-current.ts`, with their tests
    - Stays in the app: the next-intl wrappers in `lib/navigation/navigation.ts`, `<Link>`, the lint restrictions, the
      sitemap record, `navigation.test-d.tsx`, and the fixture with its e2e tests
    - The patch cannot ship in a package. Either keep it in the app, which makes the format of `navigation.d.ts` a
      contract between two repositories, or generate the registry from the package, with a `next.config.ts` wrapper
      that generates once for `next typegen` and `next build`, and watches `app/` in `next dev`. That removes the patch,
      but reimplements how Next.js resolves routes (route groups, parallel and intercepting routes, private folders,
      `pageExtensions`). Prototype it first, to see how much is needed
    - A separate package with an example app for its e2e tests, like `acdh-oeaw/content-lib`, not `@acdh-oeaw/lib`,
      which depends on neither Next.js nor valibot
    - Ask Next.js upstream for a global route registry, which would also fix the stale route types in `next dev`
    - Before freezing the codec API, design a custom search param, like `searchParam.custom({ decode, encode, schema })`,
      for formats the built-in ones cannot express, like a bounding box `?bbox=1,2,3,4` or a range `?years=1900-1950`.
      Base it on the first page that needs one, which decides questions like how to report an invalid part of a range
- [ ] After updating `@react-aria/optimize-locales-plugin` past 2.1.0, re-create our patch, and decide whether it should
      keep `locales: readonly string[]` in the Turbopack rule type, which upstream relaxed to `string[]` to satisfy
      Next.js's `JSONValue` (adobe/react-spectrum#10889, unreleased). `bun check` passes with the readonly type today
- [x] Inline svg icons, once the first ui icon is needed, like for `IconButton`: icons in interactive ui should not pop
      in after load like the css masks of the social media icons, and multi-colored icons cannot be masks. Start with
      hand-written `.tsx` components (like paths copied from Lucide). Only if projects regularly add icons as svg files,
      write a minimal Turbopack loader instead of `@svgr/webpack`: keep the root `<svg>` attributes as props, set the
      children with `dangerouslySetInnerHTML`, and output `*.jsx` for Turbopack to compile, without Babel
- [x] Clean up leftover `.gitignore` entries (`.pnpm-store/`, `/docker/.env`, `.turbo/`, ...)
- [ ] Recommend the Bun VS Code extension (`oven.bun-vscode`) in `.vscode/extensions.json` once it lints and formats
      (https://github.com/oven-sh/bun/issues/46767). Narrow `bun.test.filePattern`, which also matches `e2e/`, and set
      `editor.formatOnSave` and `source.fixAll.bun` in `.vscode/settings.json`
- [ ] Smoke tests against a deployment, once a deployment breaks in a way the e2e build doesn't show, like missing env
      variables, ingress or headers: tag read-only tests (pages, accessibility, metadata, seo, health) with `@deployment`,
      and run them in a project with its own `baseURL` (and `webServer` per project, Playwright 1.66) as the last step of
      `build-deploy.yaml`. Most tests need the e2e build, its fixture pages and test cookies, or local services
