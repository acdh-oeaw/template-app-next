import { createAdminLayout } from "@acdh-oeaw/cms/next/admin";

import { brand } from "#/lib/cms/brand.ts";
import { cms } from "#/lib/cms/server.ts";

/** A root layout of its own, because the styles of the admin ui and the app must not mix. */
export default createAdminLayout(cms, { brand });
