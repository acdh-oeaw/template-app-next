import type { ReactNode, SVGProps } from "react";

/** From Lucide, see `license.txt`. */
export function MenuIcon(props: Readonly<SVGProps<SVGSVGElement>>): ReactNode {
	return (
		<svg
			fill="none"
			stroke="currentColor"
			strokeLinecap="round"
			strokeLinejoin="round"
			strokeWidth={2}
			viewBox="0 0 24 24"
			xmlns="http://www.w3.org/2000/svg"
			{...props}
		>
			<path d="M4 5h16" />
			<path d="M4 12h16" />
			<path d="M4 19h16" />
		</svg>
	);
}
