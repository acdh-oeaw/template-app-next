"use client";

import { createEntryEditor } from "@acdh-oeaw/cms/next/entry-editor";

import { config } from "#/lib/cms/config.ts";
import { FigurePreview } from "#/lib/cms/figure-preview.tsx";

export const EntryEditor = createEntryEditor(config, {
	blocks: { figure: { preview: FigurePreview } },
});
