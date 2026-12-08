"use client";

import { useExtracted as useTranslations } from "next-intl";
import { createContext, type KeyboardEvent, type ReactNode, use, useId, useRef, useState } from "react";
import type { PressEvent } from "react-aria-components";

type OnNavigate = (event: PressEvent) => void;

const MobileMenuContext = createContext<OnNavigate | undefined>(undefined);

/** For the `onPress` of links in the menu, which close it. Undefined outside of it. */
export function useMobileMenuNavigate(): OnNavigate | undefined {
	return use(MobileMenuContext);
}

interface MobileMenuProps {
	children: ReactNode;
}

/**
 * Shows the navigation behind a menu button on small screens, as a disclosure that expands in place, so that it hides
 * nothing and does not need to be modal. Goes inside the navigation landmark, so that the button is found when
 * navigating by landmarks.
 *
 * Without javascript, or in browsers without the `scripting` media feature, the navigation is always expanded.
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

	/** Also for links to the current page, which do not change the pathname, but not for those opened elsewhere. */
	function onNavigate(event: PressEvent) {
		const isModified = event.altKey || event.ctrlKey || event.metaKey || event.shiftKey;

		if (!isModified) {
			close();
		}
	}

	return (
		// oxlint-disable-next-line jsx-a11y/no-static-element-interactions -- handles keys of the button and links inside
		<div onKeyDown={onKeyDown}>
			<button
				ref={buttonRef}
				aria-controls={id}
				aria-expanded={state === "open"}
				className="hidden cursor-pointer max-md:not-noscript:block"
				onClick={() => {
					setState(state === "open" ? "closed" : "open");
				}}
				type="button"
			>
				{t("Menu")}
			</button>
			<div ref={panelRef} className={state === "closed" ? "max-md:not-noscript:hidden" : "max-md:pbs-4"} id={id}>
				<MobileMenuContext value={onNavigate}>{children}</MobileMenuContext>
			</div>
		</div>
	);
}
