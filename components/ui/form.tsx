"use client";

import { type ComponentProps, type ReactNode, useEffect, useImperativeHandle, useRef } from "react";
import { Form as AriaForm } from "react-aria-components/Form";

interface FormProps extends Pick<ComponentProps<"form">, "action" | "children" | "className" | "ref"> {
	/** Errors from the server, keyed by the name of the field, whose `<FieldError>` shows them until it changes. */
	validationErrors?: Record<string, Array<string>> | undefined;
}

function isSubmitButton(element: Element | null, form: HTMLFormElement): boolean {
	return element instanceof HTMLButtonElement && element.type === "submit" && element.form === form;
}

/** Focuses the first invalid field when it is submitted, also for errors from the server. */
export function Form(props: Readonly<FormProps>): ReactNode {
	const { ref: forwardedRef, validationErrors, ...rest } = props;

	const ref = useRef<HTMLFormElement>(null);
	useImperativeHandle(forwardedRef, () => ref.current!, []);

	/**
	 * React Aria focuses the first invalid field on `invalid` events, which only the browser's validation fires, so fire
	 * them for errors from the server too. These arrive later, so only when focus is still on the submit button, to not
	 * interrupt someone who has moved on, like to correct another field.
	 *
	 * @see {@link https://github.com/adobe/react-spectrum/issues/9256}
	 */
	useEffect(() => {
		const form = ref.current;

		if (validationErrors != null && form != null && isSubmitButton(document.activeElement, form)) {
			form.checkValidity();
		}
	}, [validationErrors]);

	return <AriaForm {...rest} ref={ref} validationErrors={validationErrors} />;
}
