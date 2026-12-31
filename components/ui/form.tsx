"use client";

import { type ComponentProps, createContext, type ReactNode, use, useState } from "react";

interface FormProps extends Pick<ComponentProps<"form">, "action" | "children" | "className" | "ref"> {
	/** Errors from the server, keyed by the name of the field, whose `<FieldError>` shows them until it changes. */
	validationErrors?: Record<string, Array<string>> | undefined;
}

interface FormErrors {
	dismiss: (name: string) => void;
	errors: Record<string, Array<string>>;
}

const FormErrorsContext = createContext<FormErrors | null>(null);

interface Dismissed {
	names: ReadonlyArray<string>;
	validationErrors: FormProps["validationErrors"];
}

/** Focuses the first invalid field when it is submitted, but not for errors from the server. */
export function Form(props: Readonly<FormProps>): ReactNode {
	const { children, validationErrors, ...rest } = props;

	const [dismissed, setDismissed] = useState<Dismissed>({ names: [], validationErrors });
	/** Each response of the server has new errors, which fields that were edited before show again. */
	const dismissedNames = dismissed.validationErrors === validationErrors ? dismissed.names : [];

	const errors = Object.fromEntries(
		Object.entries(validationErrors ?? {}).filter(([name]) => !dismissedNames.includes(name)),
	);

	function dismiss(name: string): void {
		if (name in errors) {
			setDismissed({ names: [...dismissedNames, name], validationErrors });
		}
	}

	return (
		<FormErrorsContext value={{ dismiss, errors }}>
			<form {...rest}>{children}</form>
		</FormErrorsContext>
	);
}

interface ServerError {
	dismiss: () => void;
	message: string | undefined;
}

/** The error from the server for a field, which is not part of the native validation of its input. */
export function useServerError(name: string | undefined): ServerError {
	const form = use(FormErrorsContext);
	const messages = name != null ? form?.errors[name] : undefined;

	return {
		dismiss() {
			if (name != null) {
				form?.dismiss(name);
			}
		},
		message: messages != null && messages.length > 0 ? messages.join(" ") : undefined,
	};
}
