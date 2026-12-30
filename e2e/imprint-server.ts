/**
 * Stands in for the ACDH imprint service in the end-to-end tests, so that they don't depend on it. The app requests the
 * imprint on the server, while it is built, so Playwright cannot intercept the request. Listens on all interfaces, for
 * builds in Docker.
 */
const port = Number(process.argv[2]);

const headings: Record<string, string> = { de: "Offenlegung", en: "Legal disclosure" };

Bun.serve({
	port,
	fetch(request) {
		const url = new URL(request.url);
		const serviceId = /^\/(\d+)$/.exec(url.pathname)?.[1];
		const heading = headings[url.searchParams.get("locale") ?? ""];

		if (url.pathname === "/") {
			return new Response(null, { status: 204 });
		}

		if (serviceId == null || heading == null) {
			return new Response("Not found", { status: 404 });
		}

		return new Response(`<h2>${heading}</h2><p>Service ${serviceId}</p>`, {
			headers: { "content-type": "text/html; charset=utf-8" },
		});
	},
});
