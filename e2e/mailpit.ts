import { type APIRequestContext, expect } from "@playwright/test";
import * as v from "valibot";

/** The port of Mailpit's web ui and api in `docker/compose.yaml`, and in the `e2e` job in ci. */
const mailpitUrl = "http://localhost:8025";

const AddressSchema = v.object({ Name: v.string(), Address: v.string() });

const SearchResultSchema = v.object({ messages: v.array(v.object({ ID: v.string() })) });

const MessageSchema = v.object({
	From: AddressSchema,
	To: v.array(AddressSchema),
	ReplyTo: v.array(AddressSchema),
	Subject: v.string(),
	Text: v.string(),
});

export type MailpitMessage = v.InferOutput<typeof MessageSchema>;

/** Fails with a hint, rather than with the generic error of the form, when Mailpit is not running. */
export async function assertMailpitIsRunning(request: APIRequestContext): Promise<void> {
	try {
		await request.get(new URL("/livez", mailpitUrl).href);
	} catch (error) {
		throw new Error(
			`Mailpit is not running at ${mailpitUrl}. Start it with \`docker compose --env-file .env.local --file docker/compose.yaml up --detach mailpit\`.`,
			{ cause: error },
		);
	}
}

/**
 * Finds the one message that matches the query, in Mailpit's search syntax. Tests run in parallel, so the query must
 * only match the message of one test, like with a random token.
 *
 * @see {@link https://mailpit.axllent.org/docs/usage/search-filters/}
 */
export async function getMessage(request: APIRequestContext, query: string): Promise<MailpitMessage> {
	let id: string | undefined;

	await expect
		.poll(async () => {
			const url = new URL("/api/v1/search", mailpitUrl);
			url.searchParams.set("query", query);
			const response = await request.get(url.href);
			const { messages } = v.parse(SearchResultSchema, await response.json());
			id = messages[0]?.ID;
			return messages.length;
		})
		.toBe(1);

	const response = await request.get(new URL(`/api/v1/message/${String(id)}`, mailpitUrl).href);
	return v.parse(MessageSchema, await response.json());
}
