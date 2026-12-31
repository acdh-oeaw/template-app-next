"use client";

import { Field as SdkField } from "@ui-sdk/react/field";
import { Input as SdkInput, type InputOptions as SdkInputOptions } from "@ui-sdk/react/input";
import { Textarea as SdkTextarea } from "@ui-sdk/react/textarea";
import { type ComponentProps, createContext, type ReactNode, use, useState } from "react";

import { FieldErrorContext } from "#/components/ui/field.tsx";
import { useServerError } from "#/components/ui/form.tsx";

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

/** The library only passes the name and the disabled state of a field to its input. */
interface TextFieldState extends Pick<TextFieldProps, "defaultValue" | "type" | "value"> {
	onValidate: () => void;
	onValueChange: NonNullable<SdkInputOptions["onValueChange"]>;
	required: boolean | undefined;
}

const TextFieldContext = createContext<TextFieldState | null>(null);

function useTextField(): TextFieldState {
	const state = use(TextFieldContext);

	if (state == null) {
		throw new Error("`<Input>` and `<TextArea>` must be inside of a `<TextField>`.");
	}

	return state;
}

/** Connects the parts inside, and passes its state, like the name and value, to the input. */
export function TextField(props: Readonly<TextFieldProps>): ReactNode {
	const { children, className, defaultValue, isDisabled, isRequired, name, onChange, type = "text", value } = props;

	const serverError = useServerError(name);
	const [validationId, setValidationId] = useState(0);

	function onValidate(): void {
		setValidationId((id) => id + 1);
	}

	const onValueChange: TextFieldState["onValueChange"] = (value, details) => {
		/** React resets the form after its action, together with the new errors. */
		if (details.reason !== "reset") {
			serverError.dismiss();
		}

		onChange?.(value);
	};

	return (
		<SdkField
			className={className}
			disabled={isDisabled}
			/** `false` would hide the errors of the native validation. */
			invalid={serverError.message != null ? true : undefined}
			name={name}
		>
			<FieldErrorContext value={{ serverError: serverError.message, validationId }}>
				<TextFieldContext value={{ defaultValue, onValidate, onValueChange, required: isRequired, type, value }}>
					{children}
				</TextFieldContext>
			</FieldErrorContext>
		</SdkField>
	);
}

/** The field sets these. */
type FieldAttribute = "defaultValue" | "disabled" | "name" | "onChange" | "required" | "type" | "value";

type InputProps = Omit<ComponentProps<"input">, FieldAttribute>;

export function Input(props: Readonly<InputProps>): ReactNode {
	const { onBlur, onInvalid, ...rest } = props;

	const { onValidate, ...state } = useTextField();

	return (
		<SdkInput
			{...rest}
			{...state}
			onBlur={(event) => {
				onBlur?.(event);
				onValidate();
			}}
			onInvalid={(event) => {
				onInvalid?.(event);
				onValidate();
			}}
		/>
	);
}

/** The library has its own `onSubmit`, which is called with the value. */
type TextAreaProps = Omit<ComponentProps<"textarea">, FieldAttribute | "onSubmit">;

export function TextArea(props: Readonly<TextAreaProps>): ReactNode {
	const { onBlur, onInvalid, ...rest } = props;

	const { onValidate, type: _type, ...state } = useTextField();

	/**
	 * React sets the `defaultValue` of an uncontrolled textarea on every render. The library renders while handling the
	 * `input` event, when Firefox still replaces the value with the default if the first edit is text inserted by a
	 * script, like with Playwright's `fill()`.
	 */
	const [value, setValue] = useState(state.defaultValue ?? "");

	return (
		<SdkTextarea
			{...rest}
			{...state}
			onBlur={(event) => {
				onBlur?.(event);
				onValidate();
			}}
			onInvalid={(event) => {
				onInvalid?.(event);
				onValidate();
			}}
			onValueChange={(value, details) => {
				setValue(value);
				state.onValueChange(value, details);
			}}
			value={state.value ?? value}
		/>
	);
}
