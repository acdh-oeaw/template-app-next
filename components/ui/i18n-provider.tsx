"use client";

import type { ReactNode } from "react";
import { I18nProvider as AriaI18nProvider } from "react-aria-components/I18nProvider";

interface I18nProviderProps {
	children: ReactNode;
	locale: string;
}

/** The locale of the strings, formatting and text direction of the components in this folder. */
export function I18nProvider(props: Readonly<I18nProviderProps>): ReactNode {
	const { children, locale } = props;

	return <AriaI18nProvider locale={locale}>{children}</AriaI18nProvider>;
}
