import { NextIntlClientProvider } from "next-intl";
import type { ReactNode } from "react";

import { I18nProvider } from "#/components/ui/i18n-provider.tsx";
import type { Locale } from "#/lib/i18n/locales.ts";

interface ProvidersProps {
	children: ReactNode;
	locale: Locale;
}

export function Providers(props: Readonly<ProvidersProps>): ReactNode {
	const { children, locale } = props;

	return (
		<I18nProvider locale={locale}>
			<NextIntlClientProvider>{children}</NextIntlClientProvider>
		</I18nProvider>
	);
}
