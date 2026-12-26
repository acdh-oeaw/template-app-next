import type { ReactNode } from "react";

import { SearchFieldFixture } from "#/app/[locale]/e2e/react-aria-strings/search-field.tsx";
import { MainContent } from "#/components/main-content.tsx";
import { assertE2eFixture } from "#/lib/e2e/fixtures.ts";

/** Renders a React Aria component with localized strings, which no page of the app uses yet. */
export default function ReactAriaStringsFixturePage(): ReactNode {
	assertE2eFixture();

	return (
		<MainContent>
			<h1>React Aria strings</h1>
			<SearchFieldFixture />
		</MainContent>
	);
}
