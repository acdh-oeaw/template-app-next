import { basename } from "node:path";

import playwright from "@playwright/test/package.json";

import { publicEnvSchema, serverEnvSchema } from "#/lib/env/schema.ts";

/** Pins browsers, system dependencies and fonts, so that visual snapshots are the same locally and in ci. */
const image = `mcr.microsoft.com/playwright:v${playwright.version}-resolute`;

const isCI = process.env.CI === "true";

/** Docker leaves out those that are not set. In ci, there is no `.env.local`, which the container could read. */
const envNames = ["CI", "E2E_PORT", ...Object.keys(publicEnvSchema.entries), ...Object.keys(serverEnvSchema.entries)];

const volumePrefix = basename(process.cwd())
	.toLowerCase()
	.replaceAll(/[^a-z0-9_.-]/g, "-");

/** Native dependencies and build output can differ from the host. In ci they don't, and `.next/cache` is restored. */
const volumes = isCI
	? []
	: [
			`--volume=${volumePrefix}-e2e-node-modules:/work/node_modules`,
			`--volume=${volumePrefix}-e2e-next:/work/.next`,
			/** Caches bun and its packages between runs. */
			`--volume=${volumePrefix}-e2e-home:/root`,
		];

const owner = `${String(process.getuid?.() ?? 0)}:${String(process.getgid?.() ?? 0)}`;

/** Dependencies are installed without lifecycle scripts, which would write to the repository as root, like git hooks. */
const script = `
set -e
trap 'chown -R ${owner} .next e2e/snapshots test-results playwright-report 2>/dev/null || true' EXIT
export PATH="$HOME/.local/bin:$PATH"
npm install --global --prefix "$HOME/.local" --no-fund --no-audit --loglevel=error "bun@${Bun.version}"
bun install --frozen-lockfile --ignore-scripts
bun run types:generate
bun run test:e2e "$@"
`;

const container = Bun.spawn(
	[
		"docker",
		"run",
		"--rm",
		"--init",
		/** Chromium can run out of shared memory otherwise. */
		"--ipc=host",
		/** To reach the services of `docker/compose.yaml` on localhost. */
		"--network=host",
		/** CI runs on x64, and rendering can differ on arm64. */
		"--platform=linux/amd64",
		"--env=PLAYWRIGHT_CONTAINER=true",
		...envNames.map((name) => `--env=${name}`),
		`--volume=${process.cwd()}:/work`,
		...volumes,
		"--workdir=/work",
		image,
		"bash",
		"-c",
		script,
		"bash",
		...process.argv.slice(2),
	],
	{ stdio: ["inherit", "inherit", "inherit"] },
);

process.exitCode = await container.exited;
