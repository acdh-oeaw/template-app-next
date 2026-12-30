/** Expected, so only its message is printed. */
export class FeatureError extends Error {
	override readonly name = "FeatureError";
}
