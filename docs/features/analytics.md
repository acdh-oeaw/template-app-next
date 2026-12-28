# Analytics

[`components/analytics.tsx`](../../components/analytics.tsx) tracks page views with [Matomo](https://matomo.org), also
after client navigations, on the Matomo server of the ACDH by default. It sets no cookies, so it needs no consent
banner.

It only tracks when `NEXT_PUBLIC_MATOMO_ID` is set, so set the site id in the `env` of each deployment in
[`configs/deployments.ts`](../../configs/deployments.ts) that should be tracked, usually only production. It is inlined at
build time, like every public variable.

The end-to-end tests build the app with a stand-in for the Matomo server, [`e2e/matomo-server.ts`](../../e2e/matomo-server.ts),
which listens on the port after that of the app, so that they never send page views to a real one.

It is a server, and not a route that Playwright intercepts, because the build tracks page views on every page, so every
test would need the route, not only those for analytics. Playwright also
[disables the http cache](https://playwright.dev/docs/api/class-browsercontext#browser-context-route) of the browser when
a route is set, so all tests would run without it.
