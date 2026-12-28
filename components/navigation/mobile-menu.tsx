"use client";

import { useExtracted as useTranslations } from "next-intl";
import { type KeyboardEvent, type ReactNode, useId, useRef, useState } from "react";

import { CloseIcon } from "#/components/icons/close-icon.tsx";
import { MenuIcon } from "#/components/icons/menu-icon.tsx";
import { NavigateContext } from "#/components/navigation/navigation-context.tsx";
import { IconButton } from "#/components/ui/icon-button.tsx";

interface MobileMenuProps {
	children: ReactNode;
}

/**
 * Shows the navigation behind a menu button on small screens, as a disclosure that expands in place, so that it hides
 * nothing and does not need to be modal. Goes inside the navigation landmark, so that the button is found when
 * navigating by landmarks.
 *
 * Without javascript, the navigation is always expanded.
 */
export function MobileMenu(props: Readonly<MobileMenuProps>): ReactNode {
	const { children } = props;

	const t = useTranslations();
	const id = useId();
	const buttonRef = useRef<HTMLButtonElement>(null);
	const panelRef = useRef<HTMLDivElement>(null);
	const [state, setState] = useState<"closed" | "open">("closed");

	/** The focused link would be hidden, so focus moves to the button, which is kept on client navigations. */
	function close() {
		if (panelRef.current?.contains(document.activeElement) === true) {
			buttonRef.current?.focus();
		}

		setState("closed");
	}

	function onKeyDown(event: KeyboardEvent) {
		if (event.key === "Escape" && state === "open" && !event.defaultPrevented) {
			buttonRef.current?.focus();
			setState("closed");
		}
	}

	return (
		// oxlint-disable-next-line jsx-a11y/no-static-element-interactions -- handles keys of the button and links inside
		<div onKeyDown={onKeyDown}>
			{/* The name stays the same when open, because `aria-expanded` already tells the state. */}
			<IconButton
				ref={buttonRef}
				aria-controls={id}
				aria-expanded={state === "open"}
				className="hidden p-1 max-md:not-noscript:block"
				label={t("Menu")}
				onClick={() => {
					setState(state === "open" ? "closed" : "open");
				}}
			>
				{state === "open" ? <CloseIcon className="size-6" /> : <MenuIcon className="size-6" />}
			</IconButton>
			<div ref={panelRef} className={state === "closed" ? "max-md:not-noscript:hidden" : "max-md:pbs-4"} id={id}>
				<NavigateContext value={close}>{children}</NavigateContext>
			</div>
		</div>
	);
}
