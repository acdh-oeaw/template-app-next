import { createAdminPage } from "@acdh-oeaw/cms/next/admin";

import { brand } from "#/lib/cms/brand.ts";
import { EntryEditor } from "#/lib/cms/entry-editor.ts";
import { cms } from "#/lib/cms/server.ts";

export default createAdminPage(cms, { brand, EntryEditor });
