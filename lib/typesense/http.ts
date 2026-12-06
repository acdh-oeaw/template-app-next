import type { Fetch } from "#/lib/request/request.ts";

export interface ClientOptions {
	url: string;
	apiKey: string;
	/** For tests. */
	fetch?: Fetch;
}

export type Endpoint = (path: string, searchParams?: Record<string, string | number | boolean | undefined>) => URL;

export function createEndpoint(url: string): Endpoint {
	return (path, searchParams = {}) => {
		const endpoint = new URL(path, url);

		for (const [key, value] of Object.entries(searchParams)) {
			if (value !== undefined) {
				endpoint.searchParams.set(key, String(value));
			}
		}

		return endpoint;
	};
}

/** The api key goes in a header, so that it does not end up in logs and error messages with the url. */
export function createHeaders(apiKey: string): Record<string, string> {
	return { "x-typesense-api-key": apiKey };
}

/** Path segments like the name of a collection, which may contain characters like `/`. */
export function segment(value: string | number): string {
	return encodeURIComponent(String(value));
}
