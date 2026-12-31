"use client";

import { clsx } from "clsx/lite";
import type { ReactNode } from "react";
import {
	RadioButton as AriaRadioButton,
	RadioField as AriaRadioField,
	RadioGroup as AriaRadioGroup,
} from "react-aria-components/RadioGroup";

interface RadioGroupProps<TValue extends string> {
	/** A `<Label>`, and a `<Radio>` for each option. */
	children: ReactNode;
	className?: string;
	isDisabled?: boolean | undefined;
	onChange?: ((value: TValue) => void) | undefined;
	/** @default "vertical" */
	orientation?: "horizontal" | "vertical";
	/** `null` when no option is selected. */
	value: TValue | null;
}

export function RadioGroup<TValue extends string>(props: Readonly<RadioGroupProps<TValue>>): ReactNode {
	const { onChange, ...rest } = props;

	return (
		<AriaRadioGroup
			{...rest}
			onChange={(value) => {
				onChange?.(value as TValue);
			}}
		/>
	);
}

interface RadioProps {
	/** The label of the option. */
	children: ReactNode;
	className?: string;
	isDisabled?: boolean;
	value: string;
}

export function Radio(props: Readonly<RadioProps>): ReactNode {
	const { children, className, isDisabled, value } = props;

	return (
		<AriaRadioField isDisabled={isDisabled} value={value}>
			{/* The outline of the browser is on the input, which React Aria hides visually. */}
			<AriaRadioButton className={clsx("focus-visible:outline-2 focus-visible:outline-offset-2", className)}>
				{children}
			</AriaRadioButton>
		</AriaRadioField>
	);
}
