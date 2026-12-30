import { resolve } from "node:path";

import catalogLoader from "next-intl/extractor/catalogLoader";
import extractionLoader from "next-intl/extractor/extractionLoader";
import type { Plugin } from "vite";

import { extractorConfig } from "#/lib/i18n/extractor-config.ts";

type Loader = typeof catalogLoader | typeof extractionLoader;

interface LoaderResult {
	code: string;
	map?: string | null;
}

/** Calls a webpack loader of next-intl with the parts of the loader context that it reads. */
function runLoader(loader: Loader, options: object, resourcePath: string, source: string): Promise<LoaderResult> {
	const { promise, reject, resolve: resolvePromise } = Promise.withResolvers<LoaderResult>();

	const context = {
		async() {
			return (error: Error | null, code: string, map?: object) => {
				if (error != null) {
					reject(error);
				} else {
					resolvePromise({ code, map: map != null ? JSON.stringify(map) : null });
				}
			};
		},
		getOptions() {
			return options;
		},
		resourcePath,
		rootContext: resolve(import.meta.dirname, ".."),
		sourceMap: true,
	};

	loader.call(context as unknown as ThisParameterType<Loader>, source);

	return promise;
}

/**
 * Compiles `useExtracted()` to message ids, and loads the `.po` catalogs, like the next-intl plugin does for Next.js.
 * Without it, `useExtracted()` falls back to the messages in the source code, which don't change with the locale.
 */
export function nextIntl(): Plugin {
	return {
		name: "next-intl",
		enforce: "pre",
		async transform(code, id) {
			const [path = id] = id.split("?");

			if (path.endsWith(".po")) {
				return runLoader(catalogLoader, { messages: extractorConfig.messages }, path, code);
			}

			if (
				/\.[cm]?[jt]sx?$/.test(path) &&
				!path.includes("/node_modules/") &&
				(code.includes("useExtracted") || code.includes("getExtracted"))
			) {
				return runLoader(extractionLoader, extractorConfig, path, code);
			}

			return null;
		},
	};
}
