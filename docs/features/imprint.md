# Imprint

[`app/[locale]/imprint/`](../../app/[locale]/imprint/) shows the text of the
[ACDH imprint service](https://github.com/acdh-oeaw/imprint-service) for the Redmine service id of the app, in
`SERVICE_ID`. The page is prerendered, so the service must be available when building. In development, it is the default
imprint, and the end-to-end tests build the app with a stand-in for the service,
[`e2e/imprint-server.ts`](../../e2e/imprint-server.ts). Apps without it need another imprint to link to.
