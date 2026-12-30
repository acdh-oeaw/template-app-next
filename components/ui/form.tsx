"use client";

import type { ComponentProps, ReactNode } from "react";
import { Form as AriaForm } from "react-aria-components/Form";

interface FormProps extends Pick<ComponentProps<"form">, "action" | "children" | "className" | "ref"> {
	/** Errors from the server, keyed by the name of the field, whose `<FieldError>` shows them until it changes. */
	validationErrors?: Record<string, Array<string>> | undefined;
}

/** Focuses the first invalid field when it is submitted. */
export function Form(props: Readonly<FormProps>): ReactNode {
	return <AriaForm {...props} />;
}
