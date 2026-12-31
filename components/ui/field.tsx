"use client";

import { FieldDescription as SdkFieldDescription, FieldLabel as SdkFieldLabel } from "@ui-sdk/react/field";
import { createContext, type ReactNode, use } from "react";

/** The error that the field shows. */
export const FieldErrorContext = createContext<string | null>(null);

interface LabelProps {
	children: ReactNode;
	className?: string;
}

/** Labels the field or group it is in. */
export function Label(props: Readonly<LabelProps>): ReactNode {
	return <SdkFieldLabel {...props} />;
}

interface FieldErrorProps {
	/** @default The validation errors of the field. */
	children?: ReactNode;
	className?: string;
}

/**
 * Describes the field it is in. Only renders when the field is invalid.
 *
 * Not the error of the library, which announces its message, and updates it while typing.
 */
export function FieldError(props: Readonly<FieldErrorProps>): ReactNode {
	const { children, ...rest } = props;

	const error = use(FieldErrorContext);

	if (error == null) {
		return null;
	}

	return <SdkFieldDescription {...rest}>{children ?? error}</SdkFieldDescription>;
}
