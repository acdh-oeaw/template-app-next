"use client";

import type { ComponentProps, MouseEventHandler, ReactElement, ReactNode, Ref } from "react";
import { Link as AriaLink } from "react-aria-components/Link";

export interface LinkProps {
	"aria-current"?: ComponentProps<"a">["aria-current"];
	"aria-label"?: string;
	children: ReactNode;
	className?: string;
	href: string;
	id?: string;
	/** Renders text that is not a link, but is announced as a disabled one. */
	isDisabled?: boolean;
	lang?: string;
	/** Also called when the link is followed with the keyboard. */
	onClick?: MouseEventHandler;
	ref?: Ref<HTMLAnchorElement>;
	rel?: string;
	/** Renders the anchor with the link component of the router. */
	render: (props: ComponentProps<"a">) => ReactElement;
	target?: string;
}

/** Sets the interaction state of the link as attributes, like `data-focus-visible` and `data-pressed`. */
export function Link(props: Readonly<LinkProps>): ReactNode {
	const { render, ...rest } = props;

	return (
		<AriaLink
			{...rest}
			render={(domProps) => {
				if (!("href" in domProps)) {
					return <span {...domProps} />;
				}

				return render(domProps);
			}}
		/>
	);
}
