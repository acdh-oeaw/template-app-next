"use client";

import type { ComponentProps, InputEvent, ReactNode } from "react";
import { Input as AriaInput } from "react-aria-components/Input";
import { TextArea as AriaTextArea } from "react-aria-components/TextArea";
import { TextField as AriaTextField } from "react-aria-components/TextField";

interface TextFieldProps {
	/** A `<Label>`, an `<Input>` or `<TextArea>`, and a `<FieldError>`. */
	children: ReactNode;
	className?: string;
	defaultValue?: string;
	isDisabled?: boolean;
	isRequired?: boolean;
	name?: string;
	onChange?: (value: string) => void;
	/** @default "text" */
	type?: "email" | "password" | "search" | "tel" | "text" | "url";
	value?: string;
}

/** Connects the parts inside, and passes its state, like the name and value, to the input. */
export function TextField(props: Readonly<TextFieldProps>): ReactNode {
	return <AriaTextField {...props} />;
}

/** The field sets these. */
type FieldAttribute = "defaultValue" | "disabled" | "name" | "onChange" | "required" | "type" | "value";

/**
 * React Aria only clears errors on the native `change` event, when the field loses focus. This moves a button away from
 * the pointer that presses it, so the click is lost. Clear an error while typing instead, but only once the value is
 * valid, because screen readers read a message that changes after each character. Errors from the server, which are
 * custom errors, clear with the first change, because only the server can check the value again.
 *
 * @see {@link https://github.com/adobe/react-spectrum/issues/6983}
 */
function clearCorrectedError(element: HTMLInputElement | HTMLTextAreaElement): void {
	const { customError, valid } = element.validity;

	if (element.getAttribute("aria-invalid") === "true" && (valid || customError)) {
		element.dispatchEvent(new Event("change"));
	}
}

type InputProps = Omit<ComponentProps<"input">, FieldAttribute>;

export function Input(props: Readonly<InputProps>): ReactNode {
	const { onInput, ...rest } = props;

	return (
		<AriaInput
			{...rest}
			onInput={(event: InputEvent<HTMLInputElement>) => {
				onInput?.(event);
				clearCorrectedError(event.currentTarget);
			}}
		/>
	);
}

type TextAreaProps = Omit<ComponentProps<"textarea">, FieldAttribute>;

export function TextArea(props: Readonly<TextAreaProps>): ReactNode {
	const { onInput, ...rest } = props;

	return (
		<AriaTextArea
			{...rest}
			onInput={(event: InputEvent<HTMLTextAreaElement>) => {
				onInput?.(event);
				clearCorrectedError(event.currentTarget);
			}}
		/>
	);
}
