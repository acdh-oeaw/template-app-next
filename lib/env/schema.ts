import * as v from "valibot";

import { analyticsEnvEntries } from "#/lib/analytics/env-schema.ts";
import { base64ByteLength } from "#/lib/env/actions.ts";
import { generate } from "#/lib/env/generate.ts";
import { imprintEnvEntries } from "#/lib/imprint/env-schema.ts";
import { loggingEnvEntries } from "#/lib/logging/env-schema.ts";
import { mailEnvEntries } from "#/lib/mail/env-schema.ts";
import { telemetryEnvEntries } from "#/lib/telemetry/env-schema.ts";
import { typesenseEnvEntries } from "#/lib/typesense/env-schema.ts";
import { contactEnvEntries } from "#/services/contact/env-schema.ts";

/** Available in client and server code, inlined at build time. */
export const publicEnvSchema = v.object({
	NEXT_PUBLIC_APP_BASE_URL: v.pipe(
		v.string(),
		v.url(),
		v.description("Public base url of the app, used for canonical urls and metadata."),
		v.metadata({ dev: "http://localhost:3000" }),
	),
	...analyticsEnvEntries,
});

/** Available in server code only, validated on first read. */
export const serverEnvSchema = v.object({
	BUILD_MODE: v.optional(
		v.pipe(
			v.picklist(["standalone"]),
			v.description("Output mode of `next build`, set in the `Dockerfile`."),
			v.metadata({ phases: [] }),
		),
	),
	BUILD_TARGET: v.optional(
		v.pipe(
			v.picklist(["e2e"]),
			v.description(
				"Purpose of `next build`, set by the end-to-end tests. `e2e` includes the instant navigation testing API, so never set it for a user-facing deployment.",
			),
			v.metadata({ phases: [] }),
		),
	),
	NEXT_SERVER_ACTIONS_ENCRYPTION_KEY: v.optional(
		v.pipe(
			v.string(),
			v.base64(),
			base64ByteLength(16, 24, 32),
			v.description(
				"AES-GCM key to encrypt server function ids and closures, must be the same for all instances of the app. Stored in the build output by `next build`, and takes precedence over it when set at runtime.",
			),
			/** Next.js stores a key in the build output, also a generated one, so the image always contains one. */
			v.metadata({ dev: generate.base64(32), isSecretAllowedInBuild: true, phases: ["build"] }),
		),
	),
	TRUSTED_PROXY_COUNT: v.optional(
		v.pipe(
			v.string(),
			v.digits(),
			v.transform(Number),
			v.description(
				"Number of reverse proxies in front of the app that append to the `x-forwarded-for` header, used to find the client address for rate limiting. With 0, rate limits by address are off, because the client address is not known.",
			),
		),
		"0",
	),
	SEARCH_ENGINE_INDEXING: v.optional(
		v.pipe(
			v.picklist(["allowed", "disallowed"]),
			v.description(
				"Whether search engines may index the app. Set `allowed` only for the production deployment on its public domain.",
			),
			v.metadata({ phases: ["build", "runtime"] }),
		),
		"disallowed",
	),
	GOOGLE_SITE_VERIFICATION: v.optional(
		v.pipe(
			v.string(),
			v.regex(/^[\w-]+$/),
			v.description(
				"Token that verifies the app as a url-prefix property in Google Search Console, which is the `content` of the meta tag, not the whole tag.",
			),
			v.metadata({ phases: ["build", "runtime"] }),
		),
	),
	SERVICE_ID: v.pipe(
		v.string(),
		v.digits(),
		v.description(
			"Redmine service id of the app, which labels its resources in the cluster, and identifies it to services of the ACDH.",
		),
		v.metadata({ dev: "21966", phases: ["build", "runtime"] }),
	),
	...imprintEnvEntries,
	...loggingEnvEntries,
	...mailEnvEntries,
	...contactEnvEntries,
	...typesenseEnvEntries,
	...telemetryEnvEntries,
});

export type PublicEnv = v.InferOutput<typeof publicEnvSchema>;

export type ServerEnv = v.InferOutput<typeof serverEnvSchema>;

type NoKeys<T extends never> = T;

type Json = string | number | boolean | null | Array<Json> | { [key: string]: Json };

/** Only public keys start with `NEXT_PUBLIC_`, and public values are json. */
export type EnvKeyChecks = [
	NoKeys<Exclude<keyof PublicEnv, `NEXT_PUBLIC_${string}`>>,
	NoKeys<Extract<keyof ServerEnv, `NEXT_PUBLIC_${string}`>>,
	NoKeys<{ [K in keyof PublicEnv]-?: PublicEnv[K] extends Json | undefined ? never : K }[keyof PublicEnv]>,
];
