import { expect, test } from "bun:test";

import { getPackageName, getPatchedPaths } from "#/scripts/features/feature.ts";

test.each([
	["package@^1.0.0", "package"],
	["@scope/package@^1.0.0", "@scope/package"],
])("the package name of `%s` is `%s`", (dependency, name) => {
	expect(getPackageName(dependency)).toBe(name);
});

test("paths of a patch can have spaces", () => {
	expect(getPatchedPaths("diff --git a/a.ts b/a.ts\ndiff --git a/b c.ts b/b c.ts\n")).toStrictEqual(["a.ts", "b c.ts"]);
});
