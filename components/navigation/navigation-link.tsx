"use client";

import { type ReactNode, Suspense } from "react";
import type { PressEvent } from "react-aria-components";

import { Link } from "#/components/link.tsx";
import { useOnNavigate } from "#/components/navigation/navigation-context.tsx";
import { getAriaCurrent } from "#/lib/navigation/get-aria-current.ts";
import type { Href } from "#/lib/navigation/href.ts";
import { usePathname } from "#/lib/navigation/navigation-hooks.ts";

interface NavigationLinkProps {
	children: ReactNode;
	href: Href;
}

/** Also for links to the current page, which do not change the pathname, but not for those opened elsewhere. */
function useOnPress(): (event: PressEvent) => void {
	const onNavigate = useOnNavigate();

	return (event) => {
		if (!(event.altKey || event.ctrlKey || event.metaKey || event.shiftKey)) {
			onNavigate?.();
		}
	};
}

function CurrentNavigationLink(props: Readonly<NavigationLinkProps>): ReactNode {
	const { children, href } = props;

	const pathname = usePathname();
	const onPress = useOnPress();

	return (
		<Link
			aria-current={getAriaCurrent(pathname, href)}
			className="block aria-[current]:underline"
			href={href}
			onPress={onPress}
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

	const onPress = useOnPress();

	return (
		<Suspense
			fallback={
				<Link className="block aria-[current]:underline" href={href} onPress={onPress}>
					{children}
				</Link>
			}
		>
			<CurrentNavigationLink href={href}>{children}</CurrentNavigationLink>
		</Suspense>
	);
}
