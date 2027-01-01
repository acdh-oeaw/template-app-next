import { editor, githubEnv } from "#/e2e/github.ts";

/**
 * Stands in for GitHub in the end-to-end tests, for the requests that signing in to the cms makes, because the
 * development sign-in only works in `next dev`. Approves each sign-in right away, as an administrator of the
 * repository.
 */
const port = Number(process.argv[2]);

Bun.serve({
	hostname: "localhost",
	port,
	fetch(request) {
		const url = new URL(request.url);

		switch (url.pathname) {
			case "/": {
				return new Response(null, { status: 204 });
			}
			case "/login/oauth/authorize": {
				const callback = new URL(url.searchParams.get("redirect_uri")!);
				callback.searchParams.set("code", "e2e");
				callback.searchParams.set("state", url.searchParams.get("state")!);

				return Response.redirect(callback.href);
			}
			case "/login/oauth/access_token": {
				return Response.json({ access_token: "e2e" });
			}
			case `/api/v3/app/installations/${githubEnv.CMS_GITHUB_APP_INSTALLATION_ID}/access_tokens`: {
				return Response.json({ token: "e2e", expires_at: new Date(Date.now() + 60 * 60 * 1000).toISOString() });
			}
			case "/api/v3/user": {
				return Response.json({ id: editor.id, login: editor.login, name: editor.name, email: null, avatar_url: "" });
			}
			case `/api/v3/repos/${githubEnv.CMS_GITHUB_REPOSITORY}/collaborators/${editor.login}/permission`: {
				return Response.json({ permission: "admin", role_name: "admin", user: { id: editor.id } });
			}
			default: {
				return new Response("Not found", { status: 404 });
			}
		}
	},
});
