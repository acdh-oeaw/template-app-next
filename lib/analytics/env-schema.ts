import * as v from "valibot";

export const analyticsEnvEntries = {
	NEXT_PUBLIC_MATOMO_BASE_URL: v.optional(
		v.pipe(
			v.string(),
			v.url(),
			/** Resolves `matomo.js` and `matomo.php` relative to it, also when Matomo is served from a path. */
			v.transform((url) => (url.endsWith("/") ? url : `${url}/`)),
			v.description("Base url of the Matomo server that receives page views."),
		),
		"https://matomo.acdh.oeaw.ac.at/",
	),
	NEXT_PUBLIC_MATOMO_ID: v.optional(
		v.pipe(
			v.string(),
			v.digits(),
			v.description(
				"Matomo site id of the deployment. Without it, the app tracks no page views, so leave it out for local development and deployments that are not public.",
			),
		),
	),
} satisfies v.ObjectEntries;
