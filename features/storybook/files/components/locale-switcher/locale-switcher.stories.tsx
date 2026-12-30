import preview from "#/.storybook/preview.tsx";
import { LocaleSwitcher } from "#/components/locale-switcher/locale-switcher.tsx";

const meta = preview.meta({
	component: LocaleSwitcher,
});

export const Default = meta.story();
