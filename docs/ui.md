# UI layer

[`components/ui/`](../components/ui/) holds the components that the app builds its interface from, like form fields and
the radio group. They wrap [React Aria](https://react-aria.adobe.com/), which provides keyboard handling, focus
management and accessibility. The rest of the app only knows what these files export, so the component library can be
replaced without changing pages. `bun lint` checks this, see [`AGENTS.md`](../AGENTS.md).

The components are unstyled parts to compose:

```tsx
<TextField isRequired={true} name="email" type="email">
	<Label>{t("Email address")}</Label>
	<Input autoComplete="email" />
	<FieldError />
</TextField>
```

They only cover what the template uses. Add other components of React Aria, like a dialog or a combobox, in the same way
when the app needs them.

[`components/link.tsx`](../components/link.tsx) is not part of the layer: it combines its link with the typed urls and
the localized navigation of the app.

## Behavior

Types cannot describe all of the interface. An implementation with another library must also behave like this, which the
end-to-end tests check:

- Field errors show when the form is submitted, or when the server returns them, and the first field that fails native
  validation gets focus
- An error clears while typing, as soon as the value is valid, not when the field loses focus, because then the layout
  shifts while a button is pressed. An error from the server clears with the first change
- The message of an error does not change while typing, because screen readers read it again after each character
- After an error is corrected, the field does not show another one until it loses focus, or the form is submitted
- Submitting a form again with an unchanged error from the server focuses the field, and sends no request
- The components do not announce errors. Focus moves to the field, which has the error as its description, or the app
  announces them, like `<ActionErrorAlert>` for errors from the server. Otherwise they are read twice

## Replacing React Aria

1. Implement the exports of `components/ui/` with the other library, with the same props. `bun check` reports what does
   not fit
2. Style the state of components with the same variants, like `selected:`. In `styles/index.css`, replace
   `tailwindcss-react-aria-components`, which defines them, with a `@custom-variant` for each variant in use
3. Change the library in `uiLibraryPattern` in `configs/oxlint.config.ts`
4. Remove `optimizeLocales` from `next.config.ts`, the fixture `app/[locale]/e2e/react-aria-strings/` with its test in
   `e2e/locale-switcher.test.ts` and its entry in `lib/navigation/static-pages.ts`, the skill
   `.claude/skills/react-aria/`, and the packages and the patch of React Aria from `package.json`
5. Run `bun run test:e2e`, which tests forms, the color scheme switcher, links and accessibility in the browser
