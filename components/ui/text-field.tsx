"use client";

import type { ComponentProps, ReactNode } from "react";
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

type InputProps = Omit<ComponentProps<"input">, FieldAttribute>;

export function Input(props: Readonly<InputProps>): ReactNode {
	return <AriaInput {...props} />;
}

type TextAreaProps = Omit<ComponentProps<"textarea">, FieldAttribute>;

export function TextArea(props: Readonly<TextAreaProps>): ReactNode {
	return <AriaTextArea {...props} />;
}
