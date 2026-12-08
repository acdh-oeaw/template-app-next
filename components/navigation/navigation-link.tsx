"use client";

import { type ReactNode, Suspense } from "react";

import { Link } from "#/components/link.tsx";
import { useMobileMenuNavigate } from "#/components/navigation/mobile-menu.tsx";
import { getAriaCurrent } from "#/lib/navigation/get-aria-current.ts";
import type { Href } from "#/lib/navigation/href.ts";
import { usePathname } from "#/lib/navigation/navigation-hooks.ts";

interface NavigationLinkProps {
	children: ReactNode;
	href: Href;
}

function CurrentNavigationLink(props: Readonly<NavigationLinkProps>): ReactNode {
	const { children, href } = props;

	const pathname = usePathname();
	const onNavigate = useMobileMenuNavigate();

	return (
		<Link
			aria-current={getAriaCurrent(pathname, href)}
			className="block aria-[current]:underline"
			href={href}
			onPress={onNavigate}
		>
			{children}
		</Link>
	);
}

/**
 * The pathname is unknown when prerendering dynamic params missing from `generateStaticParams`, so `usePathname`
 * suspends, and the fallback renders the link without `aria-current`.
 */
export function NavigationLink(props: Readonly<NavigationLinkProps>): ReactNode {
	const { children, href } = props;

	const onNavigate = useMobileMenuNavigate();

	return (
		<Suspense
			fallback={
				<Link className="block aria-[current]:underline" href={href} onPress={onNavigate}>
					{children}
				</Link>
			}
		>
			<CurrentNavigationLink href={href}>{children}</CurrentNavigationLink>
		</Suspense>
	);
}
