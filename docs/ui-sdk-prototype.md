# Prototype: UI SDK instead of React Aria

This branch implements [`components/ui/`](../components/ui/) with [UI SDK](https://ui-sdk.dev) (`0.1.0-beta.26`) instead
of React Aria. No page or form changed, only a comment in `components/link.tsx`.

The goal is an interface that the app relies on, and that different component libraries can implement. This branch stays
open as a second implementation, to find where the interface is missing something, or has details of React Aria in it.
Resolve what it finds on `main`, with an end-to-end test that both implementations pass, then rebase this branch. These
are the sharp edges, grouped by the layer that could resolve them.

## UI layer: resolved here, permanent cost of this library

| Sharp edge                                                                                                                             | What the prototype does                                                                                                                    |
| -------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| A form has no `validationErrors`. Server errors are set on each field, and the app has to clear them                                   | `Form` provides them in a context, and drops the error of a field when it is edited                                                        |
| The `FieldError` of the library validates again after each character, and announces its message                                        | `TextField` decides when to show an error, and `FieldError` renders it as a description. Of the validation of the library, nothing is left |
| A form reset calls `onValueChange` too, so clearing errors there would drop the new ones, because React resets a form after its action | Ignore changes with the reason `reset`                                                                                                     |
| A field only passes `name` and `disabled` to its input, not `type`, `required` or the value                                            | `TextField` passes them in a context                                                                                                       |
| Only a field connects a label to a radio group, but our `<Label>` is inside the group                                                  | `RadioGroup` renders a field with `display: contents` around it                                                                            |
| `Textarea` replaces the native `onSubmit` with its own                                                                                 | Not in our props                                                                                                                           |
| There is no link component                                                                                                             | A native link. `data-pressed` and `data-focus-visible` are gone, so style links with css states                                            |
| Built-in strings are English, like "Loading", "Choose date" or "Previous month". React Aria translates its own                         | Not needed yet. Components that have them must require translated labels as props                                                          |

## UI layer: decisions on the interface

- `I18nProvider` has no effect, because the library reads `lang` from the document. Is it part of the interface, or a
  detail of React Aria that belongs behind it?
- `Radio` is a `<button role="radio">`, not a label around an input. Both fit the interface, but css or tests that expect
  an `<input>` do not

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

## Fixed in pull requests to `main`

Differences in behavior that types do not show. Both implementations pass the new tests.

- When errors clear was not specified. React Aria cleared them on blur, which moved the "Send" button away from the
  pointer, so the first click after correcting errors was lost. They now clear while typing, once the value is valid: #146
- UI SDK updates the message of an error while typing, shows a corrected error again before the value is complete, and
  announces both. NVDA read a full sentence, twice, after each character, and errors from the server twice. When errors
  show, and that the app announces them, is now specified: #146
- After an error from the server, UI SDK submitted the unchanged form again. React Aria focuses the field, which is now
  specified: #146
- The focused option of the color scheme switcher had no visible focus indicator with React Aria, because it is on a
  visually hidden input. A focus indicator is now part of what `Radio` provides: #147

## Measured in Chromium

|                              | React Aria | UI SDK |
| ---------------------------- | ---------- | ------ |
| JavaScript of `/en`, gzipped | 192 kB     | 200 kB |

NVDA runs in ci, for the contact form and navigation. Not tested: other screen readers, right-to-left text, and components that
the template does not use, like a dialog or a combobox, where most of the value of a component library is.
