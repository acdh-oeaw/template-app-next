"use client";

import { Field as SdkField } from "@ui-sdk/react/field";
import { Radio as SdkRadio, RadioGroup as SdkRadioGroup } from "@ui-sdk/react/radio";
import type { ReactNode } from "react";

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
	const { children, className, isDisabled, onChange, orientation = "vertical", value } = props;

	return (
		/** Only a field connects a label to the group. It has no box, so that `className` lays out the label too. */
		<SdkField className="contents" disabled={isDisabled}>
			<SdkRadioGroup
				aria-orientation={orientation}
				className={className}
				onValueChange={(value) => {
					if (value != null) {
						onChange?.(value);
					}
				}}
				value={value}
			>
				{children}
			</SdkRadioGroup>
		</SdkField>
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
		<SdkRadio className={className} disabled={isDisabled} value={value}>
			{children}
		</SdkRadio>
	);
}
