import { expect, test } from "@playwright/test";

test.describe("security headers", () => {
	for (const pathname of ["/en", "/en/does-not-exist", "/favicon.ico", "/api/health/live"]) {
		test(`are set for ${pathname}`, async ({ request }) => {
			const response = await request.get(pathname);
			const headers = response.headers();

			expect(headers["content-security-policy"]).toContain("frame-ancestors 'self'");
			expect(headers["referrer-policy"]).toBe("strict-origin-when-cross-origin");
			expect(headers["x-content-type-options"]).toBe("nosniff");
			expect(headers).not.toHaveProperty("x-powered-by");
		});
	}
});
