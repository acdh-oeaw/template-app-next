import type { ReactNode, SVGProps } from "react";

/** From Lucide, see `license.txt`. */
export function CloseIcon(props: Readonly<SVGProps<SVGSVGElement>>): ReactNode {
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
			<path d="M18 6 6 18" />
			<path d="m6 6 12 12" />
		</svg>
	);
}
