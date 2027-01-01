import * as v from "valibot";

import { generate } from "#/lib/env/generate.ts";

/**
 * With `CMS_STORAGE=filesystem`, local development does not use the GitHub variables. They are required anyway, so that
 * a deployment without them fails, instead of the admin ui.
 */
const unused = "unused";

export const cmsEnvEntries = {
	CMS_GITHUB_APP_ID: v.pipe(
		v.string(),
		v.nonEmpty(),
		v.description("Id of the GitHub App that reads and commits content, and that editors sign in with."),
		v.metadata({ dev: unused }),
	),
	CMS_GITHUB_APP_INSTALLATION_ID: v.pipe(
		v.string(),
		v.nonEmpty(),
		v.description("Id of the installation of the GitHub App in the repository."),
		v.metadata({ dev: unused }),
	),
	CMS_GITHUB_APP_PRIVATE_KEY: v.pipe(
		v.string(),
		v.nonEmpty(),
		v.description("Private key of the GitHub App, with the content of the pem file."),
		v.metadata({ dev: unused }),
	),
	CMS_GITHUB_BRANCH: v.optional(
		v.pipe(
			v.string(),
			v.nonEmpty(),
			v.description("Branch with the published content, which should be the one that is deployed."),
		),
		"main",
	),
	CMS_GITHUB_CLIENT_ID: v.pipe(
		v.string(),
		v.nonEmpty(),
		v.description("Client id of the GitHub App."),
		v.metadata({ dev: unused }),
	),
	CMS_GITHUB_CLIENT_SECRET: v.pipe(
		v.string(),
		v.nonEmpty(),
		v.description("Client secret of the GitHub App."),
		v.metadata({ dev: unused }),
	),
	CMS_GITHUB_REPOSITORY: v.pipe(
		v.string(),
		v.regex(/^[\w.-]+\/[\w.-]+$/),
		v.description(
			"Repository with the content, like `acdh-oeaw/template-app-next`. Its collaborators are the editors.",
		),
		v.metadata({ dev: "acdh-oeaw/template-app-next" }),
	),
	CMS_GITHUB_URL: v.optional(
		v.pipe(v.string(), v.url(), v.description("Url of GitHub, or of a GitHub Enterprise server.")),
		"https://github.com",
	),
	CMS_GITHUB_WEBHOOK_SECRET: v.pipe(
		v.string(),
		v.nonEmpty(),
		v.description("Secret of the webhook of the GitHub App, which announces pushed content."),
		v.metadata({ dev: unused }),
	),
	CMS_SESSION_SECRET: v.pipe(
		v.string(),
		v.minLength(32),
		v.description("Encrypts the sessions of editors. Changing it signs everyone out."),
		v.metadata({ dev: generate.hex(32) }),
	),
	CMS_STORAGE: v.optional(
		v.pipe(
			v.picklist(["filesystem", "github"]),
			v.description(
				"Where content is read and saved. `filesystem` is the working tree, only for local development, where anyone can sign in, and for tests.",
			),
			v.metadata({ dev: "filesystem" }),
		),
		"github",
	),
} satisfies v.ObjectEntries;
