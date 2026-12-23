import optimizeLocales from "@react-aria/optimize-locales-plugin";
import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";
import { PHASE_DEVELOPMENT_SERVER, PHASE_PRODUCTION_BUILD } from "next/constants";

import { assertPublicEnv, createServerEnv } from "#/lib/env/parse.ts";
import { extractorConfig } from "#/lib/i18n/extractor-config.ts";
import { getLanguage, locales } from "#/lib/i18n/locales.ts";

const languages = Array.from(new Set(locales.map((locale) => getLanguage(locale))));

/**
 * Keeps the strings of the app's languages in the browser bundle too. `LocalizedStringProvider` would inject them with
 * an inline script instead, but it does not run when Next.js renders a page on the client only, like after
 * `notFound()`, and its strings cannot change on client navigations to another locale. React Aria only ships some
 * regional variants (e.g. "en-US" but not "en-GB"), and the plugin matches regions exactly, so it is configured with
 * languages.
 *
 * @see {@link https://github.com/vercel/next.js/issues/62228}
 */
const localeOptimization = optimizeLocales.turbopack({ locales: languages });

const plugins: Array<(config: NextConfig) => NextConfig> = [
	createNextIntlPlugin({
		requestConfig: "./lib/i18n/request.ts",
		experimental: {
			...extractorConfig,
			messages: { ...extractorConfig.messages, precompile: true },
			extract: true,
		},
	}),
];

export default function createConfig(phase: string): NextConfig {
	const env = createServerEnv();

	/** Read by Next.js directly from `process.env`, so validate it when loading the config. */
	void env.NEXT_SERVER_ACTIONS_ENCRYPTION_KEY;

	const define: Record<string, string> =
		phase === PHASE_DEVELOPMENT_SERVER || phase === PHASE_PRODUCTION_BUILD
			? {
					/** Read when bundling, and again by `next dev` when `.env*` files change, but not by `next typegen`. */
					get __PUBLIC_ENV__() {
						return JSON.stringify(assertPublicEnv());
					},
				}
			: {};

	const config: NextConfig = {
		experimental: {
			agentFeedback: true,
			agentUpgrade: false,
			exposeTestingApiInProductionBuild: env.BUILD_TARGET === "e2e",
			globalNotFound: true,
			requestInsights: true,
			strictRouteTypes: true,
			turbopackRustReactCompiler: true,
		},
		cacheComponents: true,
		/** Traefik compresses responses, also with brotli and zstd, but not when they are already compressed. */
		compress: false,
		compiler: {
			define,
		},
		/**
		 * Also for static files and error responses. Traefik sets `strict-transport-security`. The policy leaves out
		 * scripts and styles: allowing Next.js's inline scripts needs a nonce, which prerendered pages cannot have.
		 */
		headers() {
			const headers = [
				{ key: "content-security-policy", value: "base-uri 'self'; frame-ancestors 'self'; object-src 'none'" },
				{ key: "referrer-policy", value: "strict-origin-when-cross-origin" },
				{ key: "x-content-type-options", value: "nosniff" },
			];

			/**
			 * Disallowing crawling in `robots.txt` does not prevent indexing: crawlers can still list linked urls, because
			 * they never see a `noindex`.
			 *
			 * @see {@link https://developers.google.com/search/docs/crawling-indexing/block-indexing}
			 */
			if (env.SEARCH_ENGINE_INDEXING !== "allowed") {
				headers.push({ key: "x-robots-tag", value: "noindex, nofollow" });
			}

			return Promise.resolve([{ source: "/:path*", headers }]);
		},
		output: env.BUILD_MODE,
		partialPrefetching: true,
		poweredByHeader: false,
		reactCompiler: true,
		turbopack: {
			rules: {
				"*.css": {
					loaders: ["@tailwindcss/turbopack"],
				},
				...localeOptimization.rules,
			},
		},
		typedRoutes: false,
		typescript: {
			/** Type checking runs separately with `bun run types:check`, so `next build` does not repeat it. */
			ignoreBuildErrors: true,
		},
	};

	return plugins.reduce((config, plugin) => plugin(config), config);
}
