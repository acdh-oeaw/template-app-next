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
	createAppTokenProvider,
	createGitHubClient,
	createGitHubStorage,
	type GitHubClient,
	type GitHubStorage,
} from "@acdh-oeaw/cms/storage/github";
import { createGitHubWebhook } from "@acdh-oeaw/cms/webhooks/github";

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
		auth: createAppTokenProvider({
			appId: env.CMS_GITHUB_APP_ID,
			installationId: env.CMS_GITHUB_APP_INSTALLATION_ID,
			privateKey: env.CMS_GITHUB_APP_PRIVATE_KEY,
			baseUrl: getApiUrl(),
		}),
		baseUrl: getApiUrl(),
	});
}

function createStorage(): GitHubStorage {
	const branch = env.CMS_GITHUB_BRANCH;

	return createGitHubStorage({
		client: createClient(),
		branch,
		/** Otherwise deployments of different branches share their drafts and comments. */
		branchPrefix: branch === "main" ? "cms/" : `cms-${branch}/`,
	});
}

/** Shared, because Next.js loads this module separately for pages, route handlers and the proxy. */
export const cms = createSingleton("cms", () => {
	/** The build reads the content that it was checked out with, so that it needs no token. */
	const isFilesystem = isBuildPhase() || env.CMS_STORAGE === "filesystem";

	const githubStorage = isFilesystem ? undefined : createStorage();

	return createCms({
		config,
		baseUrl: publicEnv.NEXT_PUBLIC_APP_BASE_URL,
		storage:
			githubStorage ??
			/** Not traced, which would add the whole project to the standalone output. */
			createFilesystemStorage({ root: /* turbopackIgnore: true */ process.cwd() }),
		webhooks:
			githubStorage != null
				? { github: createGitHubWebhook({ storage: githubStorage, secret: env.CMS_GITHUB_WEBHOOK_SECRET }) }
				: {},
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
