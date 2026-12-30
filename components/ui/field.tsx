"use client";

import type { ReactNode } from "react";
import { FieldError as AriaFieldError } from "react-aria-components/FieldError";
import { Label as AriaLabel } from "react-aria-components/Label";

interface LabelProps {
	children: ReactNode;
	className?: string;
}

/** Labels the field or group it is in. */
export function Label(props: Readonly<LabelProps>): ReactNode {
	return <AriaLabel {...props} />;
}

interface FieldErrorProps {
	/** @default The validation errors of the field. */
	children?: ReactNode;
	className?: string;
}

/** Describes the field it is in. Only renders when the field is invalid. */
export function FieldError(props: Readonly<FieldErrorProps>): ReactNode {
	return <AriaFieldError {...props} />;
}
