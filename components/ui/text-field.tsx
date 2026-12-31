"use client";

import { Field as SdkField } from "@ui-sdk/react/field";
import { Input as SdkInput, type InputOptions as SdkInputOptions } from "@ui-sdk/react/input";
import { Textarea as SdkTextarea } from "@ui-sdk/react/textarea";
import {
	type ComponentProps,
	createContext,
	type ReactNode,
	type SyntheticEvent,
	use,
	useEffect,
	useRef,
	useState,
} from "react";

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

type FieldElement = HTMLInputElement | HTMLTextAreaElement;

/** The library only passes the name and the disabled state of a field to its input. */
interface TextFieldState extends Pick<TextFieldProps, "defaultValue" | "type" | "value"> {
	onBlur: (element: FieldElement) => void;
	onInput: (element: FieldElement) => void;
	onInvalid: (event: SyntheticEvent<FieldElement>) => void;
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

function isFirstInvalid(element: FieldElement): boolean {
	const elements = Array.from(element.form?.elements ?? []) as Array<Partial<FieldElement>>;

	return elements.find((element) => element.validity?.valid === false) === element;
}

/**
 * Connects the parts inside, and passes its state, like the name and value, to the input.
 *
 * Decides itself when to show an error, because the library validates again after each character.
 */
export function TextField(props: Readonly<TextFieldProps>): ReactNode {
	const { children, className, defaultValue, isDisabled, isRequired, name, onChange, type = "text", value } = props;

	const ref = useRef<HTMLDivElement>(null);
	const serverError = useServerError(name);
	const [nativeError, setNativeError] = useState<string | null>(null);
	const error = serverError.message ?? nativeError;

	/** The browser does not submit the form again until the error from the server is dismissed. */
	useEffect(() => {
		ref.current?.querySelector<FieldElement>("input, textarea")?.setCustomValidity(serverError.message ?? "");
	}, [serverError.message]);

	const state: TextFieldState = {
		defaultValue,
		onBlur(element) {
			if (nativeError != null) {
				setNativeError(element.validity.valid ? null : element.validationMessage);
			}
		},
		onInput(element) {
			if (element.validity.valid) {
				setNativeError(null);
			}
		},
		onInvalid(event) {
			const element = event.currentTarget;

			/** Shows the error in the page instead of the browser's popup. */
			event.preventDefault();

			if (serverError.message == null) {
				setNativeError(element.validationMessage);
			}

			if (isFirstInvalid(element)) {
				element.focus();
			}
		},
		onValueChange(value, details) {
			/** React resets the form after its action, together with the new errors. */
			if (details.reason !== "reset") {
				serverError.dismiss();
			}

			onChange?.(value);
		},
		required: isRequired,
		type,
		value,
	};

	return (
		<SdkField ref={ref} className={className} disabled={isDisabled} invalid={error != null} name={name}>
			<FieldErrorContext value={error}>
				<TextFieldContext value={state}>{children}</TextFieldContext>
			</FieldErrorContext>
		</SdkField>
	);
}

/** The field sets these. */
type FieldAttribute = "defaultValue" | "disabled" | "name" | "onChange" | "required" | "type" | "value";

type InputProps = Omit<ComponentProps<"input">, FieldAttribute>;

export function Input(props: Readonly<InputProps>): ReactNode {
	const { onBlur, onInput, onInvalid, ...rest } = props;

	const field = useTextField();

	return (
		<SdkInput
			{...rest}
			defaultValue={field.defaultValue}
			onBlur={(event) => {
				onBlur?.(event);
				field.onBlur(event.currentTarget);
			}}
			onInput={(event) => {
				onInput?.(event);
				field.onInput(event.currentTarget);
			}}
			onInvalid={(event) => {
				onInvalid?.(event);
				field.onInvalid(event);
			}}
			onValueChange={field.onValueChange}
			required={field.required}
			type={field.type}
			value={field.value}
		/>
	);
}

/** The library has its own `onSubmit`, which is called with the value. */
type TextAreaProps = Omit<ComponentProps<"textarea">, FieldAttribute | "onSubmit">;

export function TextArea(props: Readonly<TextAreaProps>): ReactNode {
	const { onBlur, onInput, onInvalid, ...rest } = props;

	const field = useTextField();

	/**
	 * React sets the `defaultValue` of an uncontrolled textarea on every render. The library renders while handling the
	 * `input` event, when Firefox still replaces the value with the default if the first edit is text inserted by a
	 * script, like with Playwright's `fill()`.
	 */
	const [value, setValue] = useState(field.defaultValue ?? "");

	return (
		<SdkTextarea
			{...rest}
			defaultValue={field.defaultValue}
			onBlur={(event) => {
				onBlur?.(event);
				field.onBlur(event.currentTarget);
			}}
			onInput={(event) => {
				onInput?.(event);
				field.onInput(event.currentTarget);
			}}
			onInvalid={(event) => {
				onInvalid?.(event);
				field.onInvalid(event);
			}}
			onValueChange={(value, details) => {
				setValue(value);
				field.onValueChange(value, details);
			}}
			required={field.required}
			value={field.value ?? value}
		/>
	);
}
