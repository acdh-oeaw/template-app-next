import { createCms } from "@acdh-oeaw/cms";
import {
	createAllowAllAuthorizer,
	createCachedAuthorizer,
	createGitHubRepositoryAuthorizer,
} from "@acdh-oeaw/cms/auth";
import { createDevelopmentAuthProvider } from "@acdh-oeaw/cms/auth/development";
import { createGitHubAuthProvider } from "@acdh-oeaw/cms/auth/github";
import { createSingleton } from "@acdh-oeaw/cms/next";
import { createFilesystemStorage } from "@acdh-oeaw/cms/storage/filesystem";
import {
	createGitHubClient,
	createGitHubStorage,
	createStaticTokenProvider,
	type GitHubClient,
} from "@acdh-oeaw/cms/storage/github";

import { config } from "#/lib/cms/config.ts";
import { isBuildPhase } from "#/lib/env/is-build-phase.ts";
import { env as publicEnv } from "#/lib/env/public.ts";
import { env } from "#/lib/env/server.ts";
import { logger } from "#/lib/logging/logger.ts";

function getApiUrl(): string {
	const url = env.CMS_GITHUB_URL.replace(/\/+$/, "");

	return url === "https://github.com" ? "https://api.github.com" : `${url}/api/v3`;
}

function createClient(): GitHubClient {
	return createGitHubClient({
		repository: env.CMS_GITHUB_REPOSITORY,
		auth: createStaticTokenProvider(env.CMS_GITHUB_TOKEN),
		baseUrl: getApiUrl(),
	});
}

/** Shared, because Next.js loads this module separately for pages, route handlers and the proxy. */
export const cms = createSingleton("cms", () => {
	/** The build reads the content that it was checked out with, so that it needs no token. */
	const isFilesystem = isBuildPhase() || env.CMS_STORAGE === "filesystem";

	return createCms({
		config,
		baseUrl: publicEnv.NEXT_PUBLIC_APP_BASE_URL,
		storage: isFilesystem
			? /** Not traced, which would add the whole project to the standalone output. */
				createFilesystemStorage({ root: /* turbopackIgnore: true */ process.cwd() })
			: createGitHubStorage({ client: createClient() }),
		auth() {
			if (isFilesystem && process.env.NODE_ENV === "development") {
				return {
					provider: createDevelopmentAuthProvider(),
					authorizer: createAllowAllAuthorizer(),
					secret: env.CMS_SESSION_SECRET,
				};
			}

			return {
				provider: createGitHubAuthProvider({
					clientId: env.CMS_GITHUB_CLIENT_ID,
					clientSecret: env.CMS_GITHUB_CLIENT_SECRET,
					baseUrl: env.CMS_GITHUB_URL,
					apiUrl: getApiUrl(),
				}),
				authorizer: createCachedAuthorizer(createGitHubRepositoryAuthorizer(createClient()), { ttl: 5 * 60 * 1000 }),
				secret: env.CMS_SESSION_SECRET,
			};
		},
		logger: {
			error(message, error) {
				logger.error({ err: error }, message);
			},
			warn(message, error) {
				logger.warn({ err: error }, message);
			},
		},
	});
});
