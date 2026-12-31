"use client";

import { FieldError as SdkFieldError, FieldLabel as SdkFieldLabel } from "@ui-sdk/react/field";
import { createContext, type ReactNode, use, useState } from "react";

interface FieldErrorState {
	/** The error from the server for the field. */
	serverError: string | undefined;
	/** Changes when the field is validated, not while typing. */
	validationId: number;
}

export const FieldErrorContext = createContext<FieldErrorState>({ serverError: undefined, validationId: 0 });

interface ValidationMessageProps {
	message: string;
}

/**
 * Keeps the first message. The library updates it while typing, and announces it, so screen readers would read a
 * message after each character.
 */
function ValidationMessage(props: Readonly<ValidationMessageProps>): ReactNode {
	const [message, _setMessage] = useState(props.message);

	return message;
}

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

	const { serverError, validationId } = use(FieldErrorContext);

	return (
		<SdkFieldError {...rest}>
			{(state) => children ?? serverError ?? <ValidationMessage key={validationId} message={state.message} />}
		</SdkFieldError>
	);
}
