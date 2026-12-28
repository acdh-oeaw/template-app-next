import { clsx } from "clsx/lite";
import type { ReactNode } from "react";

import { ColorSchemeScript } from "#/components/color-scheme/color-scheme-script.tsx";
import { getTextDirection, type Locale } from "#/lib/i18n/locales.ts";
import { firaCode, notoSans } from "#/styles/fonts.ts";

interface HtmlDocumentProps {
	children: ReactNode;
	locale: Locale;
}

export function HtmlDocument(props: Readonly<HtmlDocumentProps>): ReactNode {
	const { children, locale } = props;

	return (
		<html
			className={clsx(notoSans.variable, firaCode.variable)}
			dir={getTextDirection(locale)}
			lang={locale}
			/** `ColorSchemeScript` sets `data-color-scheme` before hydration. */
			suppressHydrationWarning={true}
		>
			<head>
				<ColorSchemeScript />
			</head>
			<body>{children}</body>
		</html>
	);
}
