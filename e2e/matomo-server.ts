/**
 * Stands in for the Matomo server in the end-to-end tests, so that they don't send page views to a real one, and the
 * browser logs no errors for a tracker that fails to load. Its `matomo.js` is empty, so the commands of the app stay in
 * `window._paq`, where the tests read them.
 */
const port = Number(process.argv[2]);

Bun.serve({
	hostname: "localhost",
	port,
	fetch(request) {
		switch (new URL(request.url).pathname) {
			case "/matomo.js": {
				return new Response("", { headers: { "content-type": "text/javascript" } });
			}
			case "/matomo.php": {
				return new Response(null, { status: 204 });
			}
			default: {
				return new Response("Not found", { status: 404 });
			}
		}
	},
});
