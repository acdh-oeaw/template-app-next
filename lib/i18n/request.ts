import { hasLocale } from "next-intl";
import { getRequestConfig, type GetRequestConfigParams } from "next-intl/server";
import { unstable_rethrow as rethrow } from "next/navigation";
import * as rootParams from "next/root-params";

import { timeZone } from "#/lib/i18n/locales.ts";
import { getMessages } from "#/lib/i18n/messages.ts";
import { routing } from "#/lib/i18n/routing.ts";

/**
 * Falls back to the default locale instead of calling `notFound()`, because `global-not-found.tsx` has no root param,
 * but renders components that read the locale from here. The locale layout responds with 404 for invalid locales.
 */
export default getRequestConfig(async (params) => {
	const requested = params.locale ?? (await getRequestLocale(params));
	const locale = hasLocale(routing.locales, requested) ? requested : routing.defaultLocale;

	const messages = await getMessages(locale);

	return {
		locale,
		messages,
		timeZone,
	};
});

/**
 * `next/root-params` throws in server actions and route handlers, so fall back to the deprecated `requestLocale` there,
 * which reads the locale that the proxy sets in a request header. This keeps `getLocale()` and `getExtracted()` working
 * there, without passing the locale from each call site.
 *
 * @see {@link https://github.com/amannn/next-intl/issues/2546}
 */
async function getRequestLocale(params: GetRequestConfigParams): Promise<string | undefined> {
	try {
		return await rootParams.locale();
	} catch (error) {
		rethrow(error);
		// oxlint-disable-next-line typescript/no-deprecated -- no replacement in server actions and route handlers yet
		return params.requestLocale;
	}
}
