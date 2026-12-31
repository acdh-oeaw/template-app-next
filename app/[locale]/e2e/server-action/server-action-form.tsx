"use client";

import { useActionState } from "react";

import { serverActionFixture } from "#/app/[locale]/e2e/server-action/actions.ts";
import { ActionErrorAlert } from "#/components/action-error-alert.tsx";
import { FieldError, Label } from "#/components/ui/field.tsx";
import { Form } from "#/components/ui/form.tsx";
import { Input, TextField } from "#/components/ui/text-field.tsx";
import { idleActionState } from "#/lib/server-actions/action-state.ts";

export function ServerActionForm(): React.ReactNode {
	const [state, action] = useActionState(serverActionFixture, idleActionState);

	const name = state.status === "error" ? state.values.name : undefined;
	const nickname = state.status === "error" ? state.values.nickname : undefined;
	const password = state.status === "error" ? state.values.password : undefined;

	return (
		<Form action={action} validationErrors={state.status === "error" ? state.fieldErrors : undefined}>
			<TextField defaultValue={typeof name === "string" ? name : ""} name="name">
				<Label>Name</Label>
				<Input />
				<FieldError />
			</TextField>

			<TextField defaultValue={typeof nickname === "string" ? nickname : ""} name="nickname">
				<Label>Nickname</Label>
				<Input />
				<FieldError />
			</TextField>

			<TextField defaultValue={typeof password === "string" ? password : ""} name="password" type="password">
				<Label>Password</Label>
				<Input />
				<FieldError />
			</TextField>

			{state.status === "error" ? <ActionErrorAlert state={state} /> : null}
			{state.status === "success" ? (
				<p role="status">
					Saved {state.data.name}
					{state.data.user != null ? ` as ${state.data.user}` : null}
				</p>
			) : null}

			<button name="outcome" type="submit" value="success">
				Succeed
			</button>
			<button name="outcome" type="submit" value="action-error">
				Fail expectedly
			</button>
			<button name="outcome" type="submit" value="error">
				Fail unexpectedly
			</button>
			<button name="outcome" type="submit" value="timeout">
				Time out
			</button>
			<button name="outcome" type="submit" value="validation-timeout">
				Time out during validation
			</button>
			<button name="outcome" type="submit" value="redirect">
				Redirect
			</button>
		</Form>
	);
}
