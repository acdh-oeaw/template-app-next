import { defineMain } from "@storybook/nextjs-vite/node";
import tailwindcss from "@tailwindcss/vite";
import { mergeConfig } from "vite";

import { nextIntl } from "#/.storybook/next-intl.ts";
import { assertPublicEnv } from "#/lib/env/parse.ts";

export default defineMain({
	framework: "@storybook/nextjs-vite",
	stories: ["../components/**/*.stories.tsx"],
	addons: ["@storybook/addon-a11y", "storybook-next-intl"],
	core: {
		disableTelemetry: true,
	},
	viteFinal(config) {
		return mergeConfig(config, {
			define: {
				/** Next.js inlines the value as a string literal, Vite as an expression. */
				__PUBLIC_ENV__: JSON.stringify(JSON.stringify(assertPublicEnv())),
			},
			plugins: [nextIntl(), tailwindcss()],
		});
	},
});
