"use client";

import type { ReactNode } from "react";
import { Button, Input, Label, SearchField } from "react-aria-components";

/** Its clear button is labelled with a localized string of React Aria. */
export function SearchFieldFixture(): ReactNode {
	return (
		<SearchField defaultValue="Query">
			<Label>Search</Label>
			<Input />
			<Button>×</Button>
		</SearchField>
	);
}
