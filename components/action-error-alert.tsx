import type { ReactNode } from "react";

import type { ActionStateError } from "#/lib/server-actions/action-state.ts";

interface ActionErrorAlertProps {
	className?: string;
	state: ActionStateError;
}

/**
 * Announces the errors of a server action, including those of the fields, because focus does not move to an invalid
 * field: the user may have moved on before the response arrives.
 */
export function ActionErrorAlert(props: Readonly<ActionErrorAlertProps>): ReactNode {
	const { className, state } = props;

	const messages = new Set([state.message, ...Object.values(state.fieldErrors).flat()]);

	return (
		/** The key replaces the element for each response, so that the same errors are announced again. */
		<p key={state.id} className={className} role="alert">
			{Array.from(messages).join(" ")}
		</p>
	);
}
