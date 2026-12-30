import "#/styles/index.css";

import a11y from "@storybook/addon-a11y";
import { definePreview } from "@storybook/nextjs-vite";
import nextIntl from "storybook-next-intl";

import { I18nProvider } from "#/components/ui/i18n-provider.tsx";
import { defaultLocale, getLanguage, type Locale, locales, timeZone } from "#/lib/i18n/locales.ts";
import { getMessages } from "#/lib/i18n/messages.ts";
import { firaCode, notoSans } from "#/styles/fonts.ts";

const messagesByLocale = Object.fromEntries(
	// oxlint-disable-next-line node/no-top-level-await -- storybook-next-intl reads the messages synchronously
	await Promise.all(locales.map(async (locale) => [locale, await getMessages(locale)] as const)),
);

/** Only for the toolbar, so casing like in a sentence, which `Intl.DisplayNames` uses for some languages, is fine. */
const localeLabels = Object.fromEntries(
	locales.map((locale) => [locale, new Intl.DisplayNames(locale, { type: "language" }).of(getLanguage(locale))]),
);

document.documentElement.classList.add(notoSans.variable, firaCode.variable);

export default definePreview({
	addons: [a11y(), nextIntl()],
	decorators: [
		(Story, context) => (
			<I18nProvider locale={context.globals["locale"] as Locale}>
				<Story />
			</I18nProvider>
		),
	],
	beforeEach(context) {
		document.documentElement.lang = context.globals["locale"] as Locale;
	},
	initialGlobals: {
		locale: defaultLocale,
		locales: localeLabels,
	},
	parameters: {
		nextjs: {
			appDirectory: true,
		},
		nextIntl: {
			defaultLocale,
			messagesByLocale,
			timeZone,
		},
	},
});
