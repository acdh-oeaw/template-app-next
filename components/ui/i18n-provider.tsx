import type { ReactNode } from "react";

interface I18nProviderProps {
	children: ReactNode;
	locale: string;
}

/** The component library reads the language and text direction from the document, so this has no effect. */
export function I18nProvider(props: Readonly<I18nProviderProps>): ReactNode {
	const { children } = props;

	return children;
}
