"use client";

import { FieldError as SdkFieldError, FieldLabel as SdkFieldLabel } from "@ui-sdk/react/field";
import { createContext, type ReactNode, use } from "react";

/** The error from the server for the field around a `<FieldError>`. */
export const ServerErrorContext = createContext<string | undefined>(undefined);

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

/** Describes the field it is in. Only renders when the field is invalid. */
export function FieldError(props: Readonly<FieldErrorProps>): ReactNode {
	const { children, ...rest } = props;

	const serverError = use(ServerErrorContext);

	return <SdkFieldError {...rest}>{(state) => children ?? serverError ?? state.message}</SdkFieldError>;
}
