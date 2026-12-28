import * as v from "valibot";

export const imprintEnvEntries = {
	IMPRINT_BASE_URL: v.optional(
		v.pipe(
			v.string(),
			v.url(),
			v.description("Base url of the ACDH imprint service."),
			v.metadata({ phases: ["build", "runtime"] }),
		),
		"https://imprint.acdh.oeaw.ac.at/",
	),
} satisfies v.ObjectEntries;
