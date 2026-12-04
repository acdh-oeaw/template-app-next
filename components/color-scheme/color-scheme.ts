export const colorSchemes = ["system", "light", "dark"] as const;

export type ColorScheme = (typeof colorSchemes)[number];

interface ColorSchemeConfig {
	attribute: string;
	colorSchemes: ReadonlyArray<ColorScheme>;
	defaultColorScheme: ColorScheme;
	storageKey: string;
}

const config: ColorSchemeConfig = {
	attribute: "data-color-scheme",
	colorSchemes,
	defaultColorScheme: "system",
	storageKey: "color-scheme",
};

function isColorScheme(value: string | null): value is ColorScheme {
	return colorSchemes.includes(value as ColorScheme);
}

/**
 * Applies `unstoredColorScheme` if given, otherwise the stored color scheme. Keeps the current one when `localStorage`
 * is not available.
 *
 * Inlined into `colorSchemeScript` with `String()`, so it must only use its parameters and browser globals.
 */
function applyColorSchemeToDocument(config: ColorSchemeConfig, unstoredColorScheme?: ColorScheme): void {
	let colorScheme = unstoredColorScheme;

	if (colorScheme === undefined) {
		try {
			const value = localStorage.getItem(config.storageKey);
			colorScheme = config.colorSchemes.includes(value as ColorScheme)
				? (value as ColorScheme)
				: config.defaultColorScheme;
		} catch {
			return;
		}
	}

	if (colorScheme === config.defaultColorScheme) {
		document.documentElement.removeAttribute(config.attribute);
	} else {
		document.documentElement.setAttribute(config.attribute, colorScheme);
	}
}

/** Runs before first paint, so the page never renders with the wrong color scheme. */
export const colorSchemeScript = `(${String(applyColorSchemeToDocument)})(${JSON.stringify(config)})`;

/**
 * A choice that could not be stored, because `localStorage` is not available. Keeps it when React replaces the
 * attributes of `<html>`, e.g. when the `[locale]` layout remounts.
 */
let unstoredColorScheme: ColorScheme | undefined;

const listeners = new Set<() => void>();

export function subscribeToColorScheme(listener: () => void): () => void {
	listeners.add(listener);

	return () => {
		listeners.delete(listener);
	};
}

/** Reads the attribute on `<html>`, which the inline script sets before hydration. */
export function getColorScheme(): ColorScheme {
	const value = document.documentElement.getAttribute(config.attribute);

	return isColorScheme(value) ? value : config.defaultColorScheme;
}

export function applyStoredColorScheme(): void {
	applyColorSchemeToDocument(config, unstoredColorScheme);

	for (const listener of listeners) {
		listener();
	}
}

/** Keeps elements with color transitions from animating while the color scheme changes. */
function disableTransitions(): () => void {
	const style = document.createElement("style");
	style.textContent = "*,*::before,*::after{transition:none!important}";
	document.head.append(style);

	return () => {
		/** Applies the new color scheme while transitions are still disabled. */
		void getComputedStyle(document.documentElement).colorScheme;

		requestAnimationFrame(() => {
			style.remove();
		});
	};
}

export function setColorScheme(colorScheme: ColorScheme): void {
	try {
		if (colorScheme === config.defaultColorScheme) {
			localStorage.removeItem(config.storageKey);
		} else {
			localStorage.setItem(config.storageKey, colorScheme);
		}

		unstoredColorScheme = undefined;
	} catch {
		unstoredColorScheme = colorScheme;
	}

	const enableTransitions = disableTransitions();
	applyStoredColorScheme();
	enableTransitions();
}

function onStorage(event: StorageEvent): void {
	/** The key is `null` when the whole storage was cleared. */
	if (event.key === config.storageKey || event.key === null) {
		applyStoredColorScheme();
	}
}

export function subscribeToStoredColorScheme(): () => void {
	window.addEventListener("storage", onStorage);

	return () => {
		window.removeEventListener("storage", onStorage);
	};
}
