import { generateKeyPairSync } from "node:crypto";

/** Signed in by `e2e/github-server.ts`. */
export const editor = { id: 1, login: "e2e-editor", name: "E2E Editor" };

/** For the build that Playwright starts. */
export const githubEnv = {
	CMS_GITHUB_APP_ID: "1",
	CMS_GITHUB_APP_INSTALLATION_ID: "1",
	CMS_GITHUB_APP_PRIVATE_KEY: generateKeyPairSync("rsa", {
		modulusLength: 2048,
		privateKeyEncoding: { type: "pkcs1", format: "pem" },
		publicKeyEncoding: { type: "spki", format: "pem" },
	}).privateKey,
	CMS_GITHUB_CLIENT_ID: "e2e",
	CMS_GITHUB_CLIENT_SECRET: "e2e",
	CMS_GITHUB_REPOSITORY: "e2e/e2e",
	CMS_GITHUB_WEBHOOK_SECRET: "e2e",
	CMS_SESSION_SECRET: "e2e".repeat(16),
};
