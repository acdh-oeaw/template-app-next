"use client";

import { createEntryEditor } from "@acdh-oeaw/cms/next/entry-editor";

import { config } from "#/lib/cms/config.ts";

export const EntryEditor = createEntryEditor(config);
