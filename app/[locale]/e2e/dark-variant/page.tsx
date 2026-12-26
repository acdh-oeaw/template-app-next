import type { ReactNode } from "react";

import { MainContent } from "#/components/main-content.tsx";
import { assertE2eFixture } from "#/lib/e2e/fixtures.ts";

/** No page of the app uses the `dark:` variant yet. */
export default function DarkVariantFixturePage(): ReactNode {
	assertE2eFixture();

	return (
		<MainContent>
			<h1 className="dark:invert">Dark variant</h1>
		</MainContent>
	);
}
