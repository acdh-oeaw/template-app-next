/**
 * A feature that is part of the template, which apps can remove with the `remove-feature` skill or by hand. Deleting
 * `paths` leaves type errors at the remaining references, so only list what `bun check` cannot find.
 *
 * Features that apps can add are in `features/`.
 */
export interface Feature {
	description: string;
	/** Files and folders that only this feature uses. */
	paths: ReadonlyArray<string>;
	/** Packages in `package.json` that only this feature uses. */
	dependencies: ReadonlyArray<string>;
	/** Services in `docker/compose.yaml` that only this feature uses. */
	composeServices: ReadonlyArray<string>;
	/** Changes that neither `bun check` nor the fields above find. */
	steps: ReadonlyArray<string>;
}

export const features = {
	analytics: {
		description:
			"Page views tracked with Matomo, without cookies, on the server of the ACDH, once a deployment sets its site id.",
		paths: [
			"components/analytics.tsx",
			"docs/features/analytics.md",
			"e2e/analytics.test.ts",
			"e2e/analytics.ts",
			"e2e/matomo-server.ts",
			"lib/analytics/",
		],
		dependencies: [],
		composeServices: [],
		steps: [
			"Remove the Matomo server from `webServer` in `configs/playwright.config.ts`, and the `NEXT_PUBLIC_MATOMO_*` variables from the `env` of the app server there.",
		],
	},
	contact: {
		description: "Contact form that sends mail over smtp, with Mailpit in local development.",
		paths: [
			"app/[locale]/contact/",
			"docs/features/contact-form.md",
			"e2e/contact.test.ts",
			"e2e/mailpit.ts",
			"e2e/screen-reader/contact.test.ts",
			"lib/mail/",
			"services/contact/",
		],
		dependencies: ["nodemailer"],
		composeServices: ["mailpit"],
		steps: [
			"Remove the variables of the contact form and mail from the `e2e` job in `.github/workflows/validate.yaml`.",
			"Remove the contact link from the expected links in `e2e/navigation.test.ts`.",
		],
	},
	imprint: {
		description:
			"Imprint page with the text of the ACDH imprint service, for the Redmine service id of the app. Websites need an imprint, so without it, link to one that applies to the app, or write a page.",
		paths: [
			"app/[locale]/imprint/",
			"docs/features/imprint.md",
			"e2e/imprint-server.ts",
			"e2e/imprint.test.ts",
			"lib/imprint/",
		],
		dependencies: [],
		composeServices: [],
		steps: [
			"Remove the imprint server from `webServer` in `configs/playwright.config.ts`, and `IMPRINT_BASE_URL` from the `env` of the app server there. Remove both from the `image` job in `.github/workflows/validate.yaml` too.",
			"Remove the imprint link from the expected links in `e2e/navigation.test.ts`.",
			"Keep `SERVICE_ID`, which also labels the resources of deployments.",
			"Tell the user that the app has no imprint anymore, and ask what to link to instead.",
		],
	},
	opentelemetry: {
		description:
			"Traces of requests with OpenTelemetry, sent to the collector of the ACDH cluster, with Jaeger in local development.",
		paths: ["docs/features/opentelemetry.md", "lib/telemetry/"],
		dependencies: [
			"@opentelemetry/api",
			"@opentelemetry/context-async-hooks",
			"@opentelemetry/core",
			"@opentelemetry/exporter-trace-otlp-proto",
			"@opentelemetry/resources",
			"@opentelemetry/sdk-trace",
		],
		composeServices: ["jaeger"],
		steps: ["Remove the OpenTelemetry variables from the `env` of the `e2e` job in `.github/workflows/validate.yaml`."],
	},
	search: {
		description:
			"Full-text search page with Typesense, with a Typesense server in local development. A skeleton to build on.",
		paths: [
			"app/[locale]/search/",
			"docs/features/search.md",
			"e2e/search.setup.ts",
			"e2e/search.test.ts",
			"e2e/search.ts",
			"lib/typesense/",
			"scripts/search-delete.ts",
			"scripts/search-index.ts",
			"services/search/",
		],
		dependencies: ["@acdh-oeaw/typesense-lib"],
		composeServices: ["typesense"],
		steps: [
			"Remove the Typesense variables from the `e2e` job in `.github/workflows/validate.yaml`.",
			"Remove the `search:index` script from `package.json`, and `scripts/search-delete.ts` and `scripts/search-index.ts` from the overrides in `configs/oxlint.config.ts`.",
			"Remove the search link from the expected links in `e2e/navigation.test.ts`, and the `/en/search` pages from `e2e/accessibility.test.ts`.",
			"Remove the `typesense` volume from `docker/compose.yaml`.",
			"Remove `createSearchIndexCronJob()` and `createSearchDeleteCronJob()`, and the `extraResources` that use it, from `configs/deployments.ts`.",
			"Remove the Typesense section from `AGENTS.md`.",
			"Remove `scripts/search-delete.ts` and `scripts/search-index.ts` from `Dockerfile` and `.dockerignore`. Also remove the `COPY` of `jobs/` from `Dockerfile`, unless another script is bundled into it.",
		],
	},
} satisfies Record<string, Feature>;
