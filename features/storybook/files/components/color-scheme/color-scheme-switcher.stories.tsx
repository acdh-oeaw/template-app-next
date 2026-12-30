import preview from "#/.storybook/preview.tsx";
import { ColorSchemeSwitcher } from "#/components/color-scheme/color-scheme-switcher.tsx";

const meta = preview.meta({
	component: ColorSchemeSwitcher,
});

export const Default = meta.story();
