import {
	createAppTokenProvider,
	createGitHubClient,
	createGitHubStorage,
	type GitHubClient,
	type GitHubStorage,
} from "@acdh-oeaw/cms/storage/github";
import type * as v from "valibot";

import type { cmsEnvEntries } from "#/lib/cms/env-schema.ts";

/** Passed as a parameter, because scripts cannot import `lib/env/server.ts`. */
export type CmsEnv = v.InferOutput<v.ObjectSchema<typeof cmsEnvEntries, undefined>>;

export function getApiUrl(env: CmsEnv): string {
	const url = env.CMS_GITHUB_URL.replace(/\/+$/, "");

	return url === "https://github.com" ? "https://api.github.com" : `${url}/api/v3`;
}

export function createClient(env: CmsEnv): GitHubClient {
	return createGitHubClient({
		repository: env.CMS_GITHUB_REPOSITORY,
		auth: createAppTokenProvider({
			appId: env.CMS_GITHUB_APP_ID,
			installationId: env.CMS_GITHUB_APP_INSTALLATION_ID,
			privateKey: env.CMS_GITHUB_APP_PRIVATE_KEY,
			baseUrl: getApiUrl(env),
		}),
		baseUrl: getApiUrl(env),
	});
}

export function createStorage(env: CmsEnv): GitHubStorage {
	const branch = env.CMS_GITHUB_BRANCH;

	return createGitHubStorage({
		client: createClient(env),
		branch,
		/** Otherwise deployments of different branches share their drafts and comments. */
		branchPrefix: branch === "main" ? "cms/" : `cms-${branch}/`,
	});
}
