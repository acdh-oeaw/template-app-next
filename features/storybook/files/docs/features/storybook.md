# Storybook

[Storybook](https://storybook.js.org) renders the stories in `*.stories.tsx` files next to their components, like
[`components/locale-switcher/locale-switcher.stories.tsx`](../../components/locale-switcher/locale-switcher.stories.tsx),
with the styles of the app, and with the `@storybook/nextjs-vite` mocks of the Next.js router. Stories use
[CSF Factories](https://storybook.js.org/docs/api/csf/csf-next): they import `preview` from `.storybook/preview.tsx`,
and create stories with `preview.meta()`, without a default export.

The globe in the toolbar switches the locale, with [storybook-next-intl](https://github.com/stevensacks/storybook-next-intl).
Storybook builds with Vite, without the next-intl plugin of `next.config.ts`, so
[`.storybook/next-intl.ts`](../../.storybook/next-intl.ts) runs its loaders in a Vite plugin: they compile `useExtracted()`
to message ids, and load `messages/*.po`. Storybook renders in the browser, so components that need the server, like with
`getExtracted()`, have no stories.

```sh
bun run storybook        # http://localhost:6006
bun run storybook:build  # into storybook-static/
```

Storybook does not show the props of components in the controls yet, and warns that "React docgen is unavailable". It
reads them with the sync api of TypeScript 7.1, which does not work in Bun until
[oven-sh/bun#39747](https://github.com/oven-sh/bun/issues/39747) is fixed. Stories render and build without it. Remove
this note once the warning is gone.
