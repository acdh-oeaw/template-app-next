# Component API of the UI layer

Status: proposal, not implemented.

The app relies on the interface of [`components/ui/`](ui.md), and different component libraries can implement it. So far,
the interface has the shape of React Aria, because that was the first implementation. The prototype with UI SDK (#144)
showed which parts of that shape are decisions, and which came with the library. This document proposes the decisions.

## Goals

- Pages, forms and other components don't change when the library does
- The interface is small enough to implement again: it only has what the app uses
- What types cannot express, like when an error clears, is written down and tested

Not a goal is to cover everything that a library can do. An app that needs more adds it to the interface first.

## Which kind of component

| Kind                 | Example                             | Trade-off                                                                       |
| -------------------- | ----------------------------------- | ------------------------------------------------------------------------------- |
| Closed components    | `<TextField label="…" error="…" />` | Easy to implement again, but each variation of the layout becomes another prop  |
| Parts of the library | trigger, portal, positioner, popup  | Flexible, but these parts and their nesting are what differs between libraries  |
| Our own parts        | `<TextField>`, `<Label>`, `<Input>` | Flexible where the app needs it, but we design the parts, and maintain the code |

**Proposal: our own parts.** A part is in the interface when the app puts content or a class name on it. Everything else,
like portals, overlays and visually hidden inputs, stays inside of the implementation.

When several places compose the same parts in the same way, add a component for that composition next to them, and keep the
parts exported.

## Rules

### Names

- Use the name of html where it has one: `disabled`, `required`, `readOnly`, `name`, `open`. This is already the rule for
  html attributes in [`AGENTS.md`](../AGENTS.md)
- A callback that receives a value is `onValueChange`, `onOpenChange` or `onQueryChange`. `onChange` always is the event of
  the DOM. Callbacks receive the value only, not details of the library, like the reason of a change
- Prefix parts with their component, like `<DialogTitle>`, except those that several components share, like `<Label>`

### Props

- Declare props with types of React and the DOM, not of the library
- Components are controlled with `value` and `onValueChange`, or uncontrolled with `defaultValue`. Support what the app
  uses, not always both
- Name states, like `status="loading"`, instead of adding a boolean for each

### Styles

- `className` is a string, not a function of the state
- States are Tailwind variants that `styles/index.css` defines, like `disabled:`, `invalid:`, `checked:`, `selected:` and
  `highlighted:`. They match the attributes of the library, which the app does not use directly
- Components bring styles only for what the app cannot see or reach, like a focus indicator when the focused element is
  visually hidden, or the backdrop of a dialog

### Text

- Text that people see, and names of controls, are props or children, so that the app translates them
- Announcements, like the number of results of a combobox, are the open question below

### Environment

- One `<UiProvider locale>` replaces `<I18nProvider>`. Each implementation passes on what its library needs, which can be
  nothing. The app does not know what the locale is used for

### Behavior

- Write down what types cannot express in [`docs/ui.md`](ui.md), and test it end to end. The tests locate elements by role
  and name, so that they pass with each implementation
- Our rule wins over the default of a library. When errors of a form show and clear is such a rule (#146)

## What changes in existing components

| Now                                 | Proposal                                       |
| ----------------------------------- | ---------------------------------------------- |
| `isDisabled`, `isRequired`          | `disabled`, `required`                         |
| `onChange(value)`                   | `onValueChange(value)`                         |
| `<I18nProvider>`                    | `<UiProvider>`                                 |
| `selected:` on `<Radio>`            | `checked:`, like for a native radio            |
| Variants from a React Aria plugin   | Variants that we define in `styles/index.css`  |
| `<Label>` inside of `<RadioGroup>`  | Unchanged, like `<legend>` inside `<fieldset>` |
| `<Form>`, `<FieldError>`, `<Input>` | Unchanged                                      |

## Checking the rules

Form fields are close to native html, so they say little about whether the rules hold. A dialog and a combobox do.

### Dialog

```tsx
<Dialog>
	<DialogTrigger>{t("Delete")}</DialogTrigger>
	<DialogContent className="max-w-prose p-4">
		<DialogTitle>{t("Delete this record?")}</DialogTitle>
		<p>{t("This cannot be undone.")}</p>
		<DialogClose>{t("Cancel")}</DialogClose>
	</DialogContent>
</Dialog>
```

Both libraries can implement these parts. The nesting inside `<DialogContent>` differs: React Aria wraps the dialog in
`ModalOverlay` and `Modal`, while UI SDK has a `DialogBackdrop` next to the content. This is why the backdrop is not a part.

Behavior to decide, because the defaults differ:

| Question                                 | React Aria | UI SDK        | Proposal                                                                |
| ---------------------------------------- | ---------- | ------------- | ----------------------------------------------------------------------- |
| Does pressing outside close the dialog?  | No         | Yes           | No, because it can lose what someone entered. Escape always closes it   |
| What gets focus first?                   | The dialog | First control | The dialog, so that its title is read, unless a control has `autoFocus` |
| What gets focus after the dialog closes? | Trigger    | Trigger       | The trigger                                                             |

### Combobox

```tsx
<Combobox name="place" onQueryChange={setQuery} onValueChange={setPlace} status={status} value={place}>
	<Label>{t("Place")}</Label>
	<ComboboxInput />
	<ComboboxTrigger label={t("Show places")} />
	<ComboboxContent>
		{places.map((place) => (
			<ComboboxOption key={place.id} value={place.id}>
				{place.name}
			</ComboboxOption>
		))}
		<ComboboxEmpty>{t("No places found.")}</ComboboxEmpty>
	</ComboboxContent>
</Combobox>
```

This is where the libraries differ most:

- **Filtering.** React Aria compares text in the locale that the app sets, UI SDK in the language of the browser. Results
  from a server must not be filtered again. Proposal: options are filtered in the locale of the page, unless
  `filter="none"`
- **Loading.** UI SDK has a `status`, which it announces. React Aria has none, so its implementation has to add it
- **Empty lists.** React Aria closes an empty list unless told otherwise, and renders its empty state with a function.
  Proposal: the list stays open and shows `<ComboboxEmpty>`
- **Announcements.** Both announce the number of results. See below

## Costs

- More code of our own. The UI SDK prototype implements the validation of a text field itself, because our rules differ
  from those of the library
- The documentation of a library no longer describes our components, so `docs/ui.md` has to
- Renaming props is a breaking change for apps that take over changes of the template. There are few uses now

This is worth it when apps use different libraries, or when we expect to replace React Aria. If neither is likely, keep the
layer and its behavior tests, but don't rename props, and accept that the interface looks like React Aria.

## Open questions

1. Do we expect apps to use different libraries, or is the layer a precaution?
2. Who translates announcements? React Aria has its own translations, which cannot be replaced with props. UI SDK is
   English, unless the app passes a function. Either `<UiProvider>` takes the messages, which React Aria ignores, or the
   implementation for UI SDK contains translations. The first keeps all translations in `messages/`
3. Is `<Link>` part of the layer? UI SDK has no link, and its implementation is a native one

## Next steps

1. Agree on the rules, and move them to `docs/ui.md` and `AGENTS.md`
2. Rename the props, define the variants, and add `<UiProvider>`, one pull request each, then rebase the prototype
3. Implement the dialog with both libraries, with tests for its behavior
4. Implement the combobox with both libraries, and revise the rules with what it shows
