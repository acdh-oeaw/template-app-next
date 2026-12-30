# App shell

The header and footer are rendered in [`app/[locale]/layout.tsx`](../app/[locale]/layout.tsx), and each page renders its own
`<MainContent>`.

On small screens, the main navigation is behind a menu button, in
[`components/navigation/mobile-menu.tsx`](../components/navigation/mobile-menu.tsx). It is a disclosure that expands in place
and pushes the content down, so it is not modal: focus can leave it, and nothing behind it is hidden. A menu that covers
the page, like a full-screen overlay, has to be modal instead, because keyboard and screen reader users would otherwise
move to content they cannot see: wrap the same list in a `Modal` and `Dialog` of React Aria, which keep focus inside and
restore it. Menus of actions, like "Rename" or "Delete" in an app, are a `Menu` of React Aria. Add these to the
[ui layer](./ui.md). Navigation stays a list of
links, also in an app.

Items with `kind: "menu"` in [`lib/navigation/main-navigation.ts`](../lib/navigation/main-navigation.ts) group links in a
disclosure, from [`components/navigation/navigation-menu.tsx`](../components/navigation/navigation-menu.tsx), which opens
as a dropdown on large screens, and expands in place in the mobile menu. Its links must follow its button in the DOM, not
be rendered in a portal, because Tab moves from the button into them.

Links, also those in a menu, can point to other sites, with `externalHref("https://example.org")` as their `href`.

That file is the root layout, so a nested layout cannot remove the shell. If some pages need a different one, like a
full-height page with its own scroll area and a different footer, move the current shell into a route group:

```
app/[locale]/
  layout.tsx            html, providers, metadata
  (default)/
    layout.tsx          current shell: min-h-full, header, footer
    (index)/page.tsx
    about/page.tsx
    not-found.tsx
  (fullscreen)/
    layout.tsx          h-full shell, different footer
    viewer/page.tsx
```

Move `not-found.tsx` as well, so that pages calling `notFound()` keep the shell. Urls that match no route render
[`app/global-not-found.tsx`](../app/global-not-found.tsx), which renders the shell itself. If `next build` then fails with
type errors in `.next/dev/types/validator.ts`, delete that file: it still points to the old paths, and
`bun run types:generate` does not update it.

## Color scheme

The switcher in [`components/color-scheme/`](../components/color-scheme/) offers system, light and dark, and is unstyled.
The choice is stored in `localStorage`, because reading a cookie would make the root layout dynamic. An inline script
sets `data-color-scheme` on `<html>` before first paint, and that attribute is the single source of truth for the
switcher.

To remove it, delete `components/color-scheme/` and `e2e/color-scheme.test.ts`, remove `<ColorSchemeScript />` and
`suppressHydrationWarning` from `components/html-document.tsx`, `<ColorSchemeSwitcher />` from `components/header.tsx`, and the
`data-color-scheme` rules from `styles/index.css`.
