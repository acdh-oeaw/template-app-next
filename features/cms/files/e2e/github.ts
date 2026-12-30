/** Signed in by `e2e/github-server.ts`. */
export const editor = { id: 1, login: "e2e-editor", name: "E2E Editor" };

/** For the build that Playwright starts. */
export const githubEnv = {
	CMS_GITHUB_CLIENT_ID: "e2e",
	CMS_GITHUB_CLIENT_SECRET: "e2e",
	CMS_GITHUB_REPOSITORY: "e2e/e2e",
	CMS_GITHUB_TOKEN: "e2e",
	CMS_SESSION_SECRET: "e2e".repeat(16),
};
