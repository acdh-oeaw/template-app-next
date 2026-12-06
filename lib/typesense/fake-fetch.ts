import type { Fetch } from "#/lib/request/request.ts";

/** A request that a client sent to the fake `fetch` of a test. */
export interface Call {
	url: URL;
	method: string;
	headers: Headers;
	body: string | undefined;
}

/** For tests of the clients: records the requests, and responds with the responses in order. */
export function createFakeFetch(responses: Array<Response>): { fetch: Fetch; calls: Array<Call> } {
	const calls: Array<Call> = [];

	return {
		calls,
		fetch: (input, init) => {
			calls.push({
				url: new URL(input instanceof Request ? input.url : String(input)),
				method: init?.method ?? "GET",
				headers: new Headers(init?.headers),
				body: typeof init?.body === "string" ? init.body : undefined,
			});

			/** Like `fetch`, rejects with the reason of an aborted signal. */
			if (init?.signal?.aborted === true) {
				return Promise.reject(init.signal.reason as Error);
			}

			return Promise.resolve(responses.shift() ?? new Response(null, { status: 500 }));
		},
	};
}

export function json(body: unknown, status = 200): Response {
	return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}
