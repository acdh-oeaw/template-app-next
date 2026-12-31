"use client";

import { clsx } from "clsx/lite";
import { type FocusEvent, type KeyboardEvent, type ReactNode, useEffect, useId, useRef, useState } from "react";

import { NavigateContext, useOnNavigate } from "#/components/navigation/navigation-context.tsx";

interface NavigationMenuProps {
	children: ReactNode;
	label: string;
}

/**
 * A disclosure that shows nested links, following the disclosure navigation menu pattern of the ARIA Authoring
 * Practices Guide. It opens as a dropdown on large screens, and expands in place in the mobile menu.
 *
 * The pattern relies on the order of the document: Tab moves from the button into the links, and on to the next item.
 * So the links must follow the button in the DOM, not be rendered in a portal, like the `Popover` of React Aria, which
 * would need focus management of its own, like a `Menu` of React Aria, whose `menu` role is for actions, not links. If
 * the dropdown is clipped, the `popover` attribute renders it in the top layer, where it stays in the DOM.
 *
 * Without javascript, the links are always shown, below the label.
 */
export function NavigationMenu(props: Readonly<NavigationMenuProps>): ReactNode {
	const { children, label } = props;

	const id = useId();
	const ref = useRef<HTMLDivElement>(null);
	const buttonRef = useRef<HTMLButtonElement>(null);
	const panelRef = useRef<HTMLDivElement>(null);
	const [state, setState] = useState<"closed" | "open">("closed");
	const onParentNavigate = useOnNavigate();

	/** Safari does not focus buttons and links on click, so focus does not leave the menu on clicks outside of it. */
	useEffect(() => {
		if (state !== "open") {
			return;
		}

		function onPointerDown(event: PointerEvent) {
			if (event.target instanceof Node && ref.current?.contains(event.target) !== true) {
				setState("closed");
			}
		}

		document.addEventListener("pointerdown", onPointerDown);

		return () => {
			document.removeEventListener("pointerdown", onPointerDown);
		};
	}, [state]);

	/** The focused link would be hidden, so focus moves to the button, which is kept on client navigations. */
	function onNavigate() {
		if (panelRef.current?.contains(document.activeElement) === true) {
			buttonRef.current?.focus();
		}

		setState("closed");
		onParentNavigate?.();
	}

	/** Handled, so that the mobile menu around it stays open. */
	function onKeyDown(event: KeyboardEvent) {
		if (event.key === "Escape" && state === "open" && !event.defaultPrevented) {
			event.preventDefault();
			buttonRef.current?.focus();
			setState("closed");
		}
	}

	/** So that the dropdown does not cover what is focused next. Without a related target, focus did not move on. */
	function onBlur(event: FocusEvent) {
		if (event.relatedTarget instanceof Node && ref.current?.contains(event.relatedTarget) !== true) {
			setState("closed");
		}
	}

	return (
		// oxlint-disable-next-line jsx-a11y/no-static-element-interactions -- handles keys and focus of the button and links inside
		<div ref={ref} className="md:relative" onBlur={onBlur} onKeyDown={onKeyDown}>
			<button
				ref={buttonRef}
				aria-controls={id}
				aria-expanded={state === "open"}
				className="cursor-pointer noscript:hidden"
				onClick={() => {
					setState(state === "open" ? "closed" : "open");
				}}
				type="button"
			>
				{label}
			</button>
			<span className="hidden noscript:inline">{label}</span>
			<div
				ref={panelRef}
				className={clsx(
					state === "closed" && "not-noscript:hidden",
					"ps-4 pbs-2 md:not-noscript:absolute md:not-noscript:inset-s-0 md:not-noscript:inset-bs-full md:not-noscript:z-10 md:not-noscript:min-w-48 md:not-noscript:bg-canvas md:not-noscript:p-4 md:not-noscript:shadow-md",
				)}
				id={id}
			>
				<NavigateContext value={onNavigate}>{children}</NavigateContext>
			</div>
		</div>
	);
}
