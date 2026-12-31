import { previews } from "#/configs/deployments.ts";

/** The outputs that `.github/workflows/preview.yaml` needs to find and delete previews. */
console.log(`name-prefix=${previews.namePrefix}\nnamespace=${previews.namespace}`);
