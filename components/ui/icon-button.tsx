import { clsx } from "clsx/lite";
import type { ComponentProps, ReactNode } from "react";

interface IconButtonProps extends Omit<
	ComponentProps<"button">,
	"aria-label" | "aria-labelledby" | "children" | "type"
> {
	/** The icon, which is hidden from screen readers. */
	children: ReactNode;
	/** The accessible name, as visually hidden text rather than `aria-label`, which browsers do not translate. */
	label: string;
	/** @default "button" */
	type?: "button" | "reset" | "submit";
}

/** A button with only an icon. Its hit area is at least 44px, also when the icon is smaller. */
export function IconButton(props: Readonly<IconButtonProps>): ReactNode {
	const { children, className, label, type = "button", ...rest } = props;

	return (
		// oxlint-disable-next-line react/button-has-type -- the prop only allows valid types
		<button {...rest} className={clsx("touch-area relative cursor-pointer", className)} type={type}>
			<span aria-hidden={true}>{children}</span>
			<span className="sr-only">{label}</span>
		</button>
	);
}
