"use client";

import { type MouseEvent, type ReactNode, Suspense } from "react";

import { Link } from "#/components/link.tsx";
import { useOnNavigate } from "#/components/navigation/navigation-context.tsx";
import { getAriaCurrent } from "#/lib/navigation/get-aria-current.ts";
import type { ExternalHref, Href } from "#/lib/navigation/href.ts";
import { usePathname } from "#/lib/navigation/navigation-hooks.ts";

interface NavigationLinkProps {
	children: ReactNode;
	href: ExternalHref | Href;
}

/** Also for links to the current page, which do not change the pathname, but not for those opened elsewhere. */
function useOnClick(): (event: MouseEvent) => void {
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
	const onClick = useOnClick();

	return (
		<Link
			aria-current={getAriaCurrent(pathname, href)}
			className="block aria-[current]:underline"
			href={href}
			onClick={onClick}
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

	const onClick = useOnClick();

	return (
		<Suspense
			fallback={
				<Link className="block aria-[current]:underline" href={href} onClick={onClick}>
					{children}
				</Link>
			}
		>
			<CurrentNavigationLink href={href}>{children}</CurrentNavigationLink>
		</Suspense>
	);
}
