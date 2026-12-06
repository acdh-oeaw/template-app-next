import { HttpError } from "#/lib/request/errors.ts";

export class CollectionNotFoundError extends Error {
	override readonly name = "CollectionNotFoundError";

	constructor(collection: string, options: { cause: unknown }) {
		super(`The collection "${collection}" does not exist.`, options);
	}
}

/** Creating something that exists, like a collection with the name of another one. */
export class TypesenseConflictError extends Error {
	override readonly name = "TypesenseConflictError";
}

export interface ImportFailure {
	id?: string;
	error: string;
}

export class TypesenseImportError extends Error {
	override readonly name = "TypesenseImportError";
	readonly failures: ReadonlyArray<ImportFailure>;

	constructor(collection: string, failures: ReadonlyArray<ImportFailure>) {
		super(
			`${String(failures.length)} documents failed to import into "${collection}", like ${failures[0]?.id ?? "one"}: ${failures[0]?.error ?? ""}`,
		);
		this.failures = failures;
	}
}

/** Typesense also responds with 404 when a field does not exist, which is a bug, so the message tells them apart. */
/** Union searches name the collection, like "`people` collection not found.". Other 404s are about fields. */
const namedCollectionNotFound = /^`[^`]+` collection not found\.$/;

export function isCollectionNotFound(status: number, message: string): boolean {
	return status === 404 && (message === "Collection not found" || namedCollectionNotFound.test(message));
}

export function getErrorMessage(error: HttpError): string {
	try {
		const body = JSON.parse(error.body) as unknown;

		if (typeof body === "object" && body != null && "message" in body && typeof body.message === "string") {
			return body.message;
		}
	} catch {
		/** Not a response of Typesense, like from a proxy in front of it. */
	}

	return error.body;
}

/** Maps the errors that callers may handle, and rethrows the others, like a 400 for an invalid request, as they are. */
export async function mapErrors<T>(promise: Promise<T>, collection?: string): Promise<T> {
	try {
		return await promise;
	} catch (error) {
		if (error instanceof HttpError) {
			const message = getErrorMessage(error);

			if (collection != null && isCollectionNotFound(error.status, message)) {
				throw new CollectionNotFoundError(collection, { cause: error });
			}

			if (error.status === 409) {
				throw new TypesenseConflictError(message, { cause: error });
			}
		}

		throw error;
	}
}

export function isNotFound(error: unknown): boolean {
	return error instanceof HttpError && error.status === 404;
}
