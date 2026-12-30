/**
 * Optional features of the template. Apps remove opt-out features they don't need, with the `remove-feature` skill or
 * by hand, and add opt-in features with the `add-feature` skill.
 */
export type Feature = OptOutFeature | OptInFeature;

/**
 * A feature in the template, which apps can remove. Deleting `paths` leaves type errors at the remaining references, so
 * only list what `bun check` cannot find.
 */
export interface OptOutFeature {
	kind: "opt-out";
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

/**
 * A feature that apps can add, as a patch in `features/<name>.patch`, which `bun run feature apply <name>` applies. The
 * patch replaces this entry with an opt-out entry, so that apps can remove the feature again.
 */
export interface OptInFeature {
	kind: "opt-in";
	description: string;
	/**
	 * Installed with `bun add`, because the patch leaves out `package.json` and `bun.lock`, which change too often. Add a
	 * version range, like `package@^1.0.0`, when a new version could break the patch.
	 */
	dependencies: ReadonlyArray<string>;
	/** Installed with `bun add --dev`. */
	devDependencies: ReadonlyArray<string>;
	/** Added to `package.json`, which the patch leaves out. */
	scripts?: Readonly<Record<string, string>>;
	/**
	 * Of the messages that the feature adds, by language, like `{ de: { News: "Aktuelles" } }`, because the patch leaves
	 * out `messages/`.
	 */
	translations?: Readonly<Record<string, Readonly<Record<string, string>>>>;
	/** Changes that the patch cannot make, like setting a GitHub secret. */
	steps: ReadonlyArray<string>;
}

export const features = {
	analytics: {
		kind: "opt-out",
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
	cms: {
		kind: "opt-in",
		description:
			"Content that editors change at `/admin`, in each locale of the app, with `@acdh-oeaw/cms`. Stored as json files in the GitHub repository. Includes a news collection as an example.",
		dependencies: ["@acdh-oeaw/cms@^0.4.0", "sharp"],
		devDependencies: [],
		translations: {
			de: {
				"All news": "Alle Meldungen",
				"Exit preview": "Vorschau beenden",
				News: "Aktuelles",
				Preview: "Vorschau",
				"There are no news yet.": "Es gibt noch keine Meldungen.",
				"This news item does not exist, or has not been translated to this language.":
					"Diese Meldung existiert nicht oder wurde nicht in diese Sprache übersetzt.",
				"You are viewing unpublished changes.": "Sie sehen unveröffentlichte Änderungen.",
			},
		},
		steps: [
			"Set `CMS_GITHUB_REPOSITORY` in `configs/deployments.ts` to the repository of the app.",
			"Replace the news collection in `lib/cms/config.ts`, `content/news/` and `app/[locale]/news/` with the content of the app, unless it has news.",
			"Tell the user to create the GitHub OAuth app, the access token and the secrets in `docs/features/cms.md` before deploying, because deployments fail without them.",
		],
	},
	contact: {
		kind: "opt-out",
		description: "Contact form that sends mail over smtp, with Mailpit in local development.",
		paths: [
			"app/[locale]/contact/",
			"docs/features/contact-form.md",
			"e2e/contact.test.ts",
			"e2e/mailpit.ts",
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
		kind: "opt-out",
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
		kind: "opt-out",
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
		kind: "opt-out",
		description:
			"Full-text search page with Typesense, with a Typesense server in local development. A skeleton to build on.",
		paths: [
			"app/[locale]/search/",
			"docs/features/search.md",
			"e2e/search.setup.ts",
			"e2e/search.test.ts",
			"e2e/search.ts",
			"lib/typesense/",
			"scripts/search-index.ts",
			"services/search/",
		],
		dependencies: ["@acdh-oeaw/typesense-lib"],
		composeServices: ["typesense"],
		steps: [
			"Remove the Typesense variables from the `e2e` job in `.github/workflows/validate.yaml`.",
			"Remove the `search:index` script from `package.json`, and `scripts/search-index.ts` from the overrides in `configs/oxlint.config.ts`.",
			"Remove the search link from the expected links in `e2e/navigation.test.ts`, and the `/en/search` pages from `e2e/accessibility.test.ts`.",
			"Remove the `typesense` volume from `docker/compose.yaml`.",
			"Remove `createSearchIndexCronJob()`, and the `extraResources` that use it, from `configs/deployments.ts`.",
			"Remove the Typesense section from `AGENTS.md`.",
			"Remove `scripts/search-index.ts` from `Dockerfile` and `.dockerignore`. Also remove the `COPY` of `jobs/` from `Dockerfile`, unless another script is bundled into it.",
		],
	},
	storybook: {
		kind: "opt-in",
		description:
			"Storybook with Vite, to develop and document components in isolation, in each locale of the app with storybook-next-intl.",
		dependencies: [],
		devDependencies: [
			"@storybook/addon-a11y",
			"@storybook/nextjs-vite",
			"@tailwindcss/vite",
			"storybook",
			"storybook-next-intl",
			"vite",
		],
		scripts: {
			storybook: "storybook dev --port 6006",
			"storybook:build": "storybook build",
		},
		steps: ["Run `bun run storybook:build`, and commit the `.storybook/storybook.lock` that it creates."],
	},
} satisfies Record<string, Feature>;
