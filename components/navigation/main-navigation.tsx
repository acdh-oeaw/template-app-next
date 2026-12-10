import { getExtracted as getTranslations } from "next-intl/server";
import type { ReactNode } from "react";

import { MobileMenu } from "#/components/navigation/mobile-menu.tsx";
import { NavigationLink } from "#/components/navigation/navigation-link.tsx";
import { NavigationMenu } from "#/components/navigation/navigation-menu.tsx";
import type { Locale } from "#/lib/i18n/locales.ts";
import { getMainNavigation, type NavigationItem } from "#/lib/navigation/main-navigation.ts";

function renderItem(item: NavigationItem): ReactNode {
	switch (item.kind) {
		case "link": {
			return <NavigationLink href={item.href}>{item.label}</NavigationLink>;
		}

		case "menu": {
			return (
				<NavigationMenu label={item.label}>
					<ul className="flex flex-col gap-2">
						{item.items.map((link) => (
							<li key={link.href}>
								<NavigationLink href={link.href}>{link.label}</NavigationLink>
							</li>
						))}
					</ul>
				</NavigationMenu>
			);
		}
	}
}

interface MainNavigationProps {
	locale: Locale;
}

export async function MainNavigation(props: Readonly<MainNavigationProps>): Promise<ReactNode> {
	const { locale } = props;

	const t = await getTranslations({ locale });
	const items = await getMainNavigation(locale);

	return (
		<nav aria-label={t("Main")} className="max-md:basis-full">
			<MobileMenu>
				<ul className="flex flex-col gap-4 md:flex-row md:flex-wrap">
					{items.map((item) => (
						<li key={item.label}>{renderItem(item)}</li>
					))}
				</ul>
			</MobileMenu>
		</nav>
	);
}
