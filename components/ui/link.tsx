"use client";

import type { ComponentProps, MouseEventHandler, ReactElement, ReactNode, Ref } from "react";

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

/** Style interaction states with css, like `focus-visible:`. The component library has no link. */
export function Link(props: Readonly<LinkProps>): ReactNode {
	const { isDisabled = false, render, ...rest } = props;

	if (isDisabled) {
		const { href: _href, onClick: _onClick, rel: _rel, target: _target, ...spanProps } = rest;

		return <span {...spanProps} aria-disabled={true} role="link" />;
	}

	return render(rest);
}
