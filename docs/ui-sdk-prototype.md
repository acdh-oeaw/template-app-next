# Prototype: UI SDK instead of React Aria

This branch implements [`components/ui/`](../components/ui/) with [UI SDK](https://ui-sdk.dev) (`0.1.0-beta.26`) instead
of React Aria. No page or form changed, only a comment in `components/link.tsx`. These are the sharp edges, grouped by
the layer that could resolve them.

## UI layer: resolved here, permanent cost of this library

| Sharp edge                                                                                                                             | What the prototype does                                                                         |
| -------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| A form has no `validationErrors`. Server errors are set on each field, and the app has to clear them                                   | `Form` provides them in a context, and drops the error of a field when it is edited             |
| A form reset calls `onValueChange` too, so clearing errors there would drop the new ones, because React resets a form after its action | Ignore changes with the reason `reset`                                                          |
| A field only passes `name` and `disabled` to its input, not `type`, `required` or the value                                            | `TextField` passes them in a context                                                            |
| Only a field connects a label to a radio group, but our `<Label>` is inside the group                                                  | `RadioGroup` renders a field with `display: contents` around it                                 |
| `Textarea` replaces the native `onSubmit` with its own                                                                                 | Not in our props                                                                                |
| There is no link component                                                                                                             | A native link. `data-pressed` and `data-focus-visible` are gone, so style links with css states |
| Built-in strings are English, like "Loading", "Choose date" or "Previous month". React Aria translates its own                         | Not needed yet. Components that have them must require translated labels as props               |

## UI layer: decisions on the interface

- `I18nProvider` has no effect, because the library reads `lang` from the document. Is it part of the interface, or a
  detail of React Aria that belongs behind it?
- `Radio` is a `<button role="radio">`, not a label around an input. Both fit the interface, but css or tests that expect
  an `<input>` do not
- When errors clear is not specified. React Aria clears them on blur, this prototype while typing
- After a server error, React Aria blocks submitting the unchanged form, and focuses the field. Here it is submitted again

## Styles

- `selected:` is now a `@custom-variant` for `data-checked`. The names of state attributes differ between libraries, so
  the variants are part of the interface, and could be defined in `styles/index.css` for React Aria too

## Template

- The patch of the `cms` feature does not apply, because the import of the React Aria plugin in `next.config.ts` is in its
  context, so its checks fail in ci. A component library as a feature would conflict with every feature that changes the
  same lines. Moving the React Aria config out of `next.config.ts` would avoid this one
- `AGENTS.md`, `docs/ui.md`, `docs/i18n.md`, `docs/upgrading.md` and the `react-aria` skill still describe React Aria

## Library: report upstream

- In Firefox, `Textarea` loses text that a script inserts as the first edit, like Playwright's `fill()`. Typing and pasting
  work. The library renders during the `input` event, and React then sets `defaultValue`. The prototype keeps the value in
  state instead. The contact form tests fail without this
- `RadioGroup` renders `disabled` on a `<div>`, where it is not valid html

## Also on `main`, with React Aria

- **The first click on "Send" is lost after correcting errors.** Errors clear on blur, so pressing the button moves it
  away from the pointer before the click. To reproduce, submit the empty contact form, fill it in, and click "Send" once.
  Reserving space for errors, or clearing them while typing, would fix it
- **The focused option of the color scheme switcher has no visible focus indicator.** The outline is on the visually
  hidden input. The label needs a `focus-visible:` style. In the prototype, the outline is on the option itself

## Measured in Chromium

|                              | React Aria                      | UI SDK         |
| ---------------------------- | ------------------------------- | -------------- |
| JavaScript of `/en`, gzipped | 192 kB                          | 200 kB         |
| Field errors from the server | in the description of the field | also announced |

Not tested: a real screen reader, right-to-left text, and components that the template does not use, like a dialog or a
combobox, where most of the value of a component library is.
