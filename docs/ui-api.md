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
  the DOM. A callback that runs in a transition is an action, see [Actions](#actions). Callbacks receive the value only, not details of the library, like the reason of a change
- Prefix parts with their component, like `<DialogTitle>`, except those that several components share, like `<Label>`

### Props

- Declare props with types of React and the DOM, not of the library
- Components are controlled with `value` and `onValueChange`, or uncontrolled with `defaultValue`. Support what the app
  uses, not always both
- Name states, like `status="loading"`, instead of adding a boolean for each

### Styles

- `className` is a string, not a function of the state
- States are Tailwind variants that `styles/index.css` defines, like `disabled:`, `invalid:`, `checked:`, `selected:` and
  `highlighted:`, `pending:`. They match the attributes of the library, which the app does not use directly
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
- React Aria is the reference for accessibility, because Adobe tests it with assistive technology. The tests of UI SDK
  use a virtual screen reader. Other implementations follow the focus handling, roles and announcements of React Aria
- Deviate from React Aria only for a documented reason, and check the result with a real screen reader. When errors of a
  form clear would be the first deviation (#146, not merged): React Aria waits until the field loses focus, which shifts the layout
  while a button is pressed. It is tested with NVDA, but not with VoiceOver

### Actions

React's convention for component libraries is that the app passes an async function, and the component runs it in a
transition, shows the new value immediately, and shows that it is pending. See
[exposing action props](https://react.dev/reference/react/useTransition#exposing-action-props-from-components).

```tsx
<Button action={archive} pendingLabel={t("Archiving")}>{t("Archive")}</Button>

<RadioGroup changeAction={saveVisibility} value={visibility}>…</RadioGroup>
```

- `action` is the main action of a component, like of a button. Others have the suffix, like `changeAction`, which
  receives the value
- `onValueChange` stays for synchronous changes. When a component has both, it runs first, outside of the transition
- The component calls `useTransition` and `useOptimistic`, and awaits the action. An app that needs something else uses
  `onValueChange` with its own transition
- We implement actions in `components/ui/`, on top of a controlled value and a change callback, which every library has.
  React Aria [proposes the same props](https://github.com/adobe/react-spectrum/pull/9894), but has not released them
- An expected error is state that the app shows next to the control. Any other error reaches the error boundary, like
  everywhere else in the app
- React does not guarantee the order of actions that overlap. Use `useActionState` where the order matters
- Text fields have no `changeAction`. A transition
  [cannot control a text input](https://react.dev/reference/react/useTransition#updating-an-input-in-a-transition-doesnt-work).
  Use `useDeferredValue` for what depends on the text, like search results

Add an action prop when a control needs one, not to all components in advance.

### Pending

- A pending button behaves like in React Aria: it stays focusable, ignores presses, and announces that it is pending and
  when it is done
- `pendingLabel` is required with `action`, because the app translates it
- The indicator is in the accessibility tree immediately, and becomes visible after a short delay, with `opacity`, so that
  fast actions don't flicker
- A submit button reads the state of its form with `useFormStatus`, so that the app does not pass it on

### Forms

`<Form action>` with `useActionState` and `createServerAction()` already follows this model, so it stays the default.
There are two limits, which a `submitAction` could remove:

- **Reset.** React resets uncontrolled fields after each action, also when it returns an error, and has
  [no option](https://github.com/facebook/react/issues/29034) to turn that off. Our forms restore the submitted values with
  `defaultValue`
- **Validation.** Only native validation runs before the action. Anything else needs a request

The form libraries don't solve this with a feature of their own. In the guides we read, none of them starts a transition
or uses `useOptimistic` itself. React Hook Form documents how the app does it:

| Library                                                                           | With server actions                                                    | Reset after an action                                                     |
| --------------------------------------------------------------------------------- | ---------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| [React Hook Form](https://react-hook-form.com/advanced-usage/server-actions)      | Validates in `onSubmit`, then calls the action in `startTransition`    | Does not happen, because the form has no `action`                         |
| [Conform](https://conform.guide/integration/nextjs)                               | Passes the result of the action to `useForm`, works without JavaScript | Long-standing [problem](https://github.com/edmundhung/conform/issues/681) |
| [TanStack Form](https://tanstack.com/form/latest/docs/framework/react/guides/ssr) | Merges the state that the action returns into the form                 | Not documented                                                            |
| [Formisch](https://formisch.dev/react/guides/handle-submission.md)                | Not found in its guides, submits with `onSubmit`                       | Not documented                                                            |
| React Aria                                                                        | `validationErrors`, as we use it. `submitAction` is proposed           | Keeps errors when React resets the form                                   |

What works is the pattern of React Hook Form, which React also
[documents](https://react.dev/reference/react-dom/components/form), and which needs no library: prevent the submission in
`onSubmit`, and call the action in `startTransition`.

**Proposal:** keep `action`. When a form needs control over reset or validation, like one that saves drafts, add
`submitAction` to our `<Form>` with this pattern:

- It receives `FormData` after native validation, like `action`, so that it accepts the same function from
  `useActionState`, and `createServerAction()` does not change
- It does not reset the form. The app does that, when the action succeeded
- It returns errors as state. React Aria proposes to throw them, which does not work with server actions, because their
  messages are removed in production
- The form then needs JavaScript, while `action` also works before hydration. This is why it is not the default
- `useFormStatus` also covers a transition from `onSubmit`, so the submit button does not change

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
<Combobox name="place" onQueryChange={setQuery} onValueChange={setPlace} value={place}>
	<Label>{t("Place")}</Label>
	<ComboboxInput />
	<ComboboxTrigger label={t("Show places")} />
	<ComboboxContent>
		<Suspense fallback={<ComboboxLoading>{t("Loading places")}</ComboboxLoading>}>
			{/* Reads the places with `use()`, and renders a `<ComboboxOption>` for each. */}
			<PlaceOptions query={deferredQuery} />
		</Suspense>
		<ComboboxEmpty>{t("No places found.")}</ComboboxEmpty>
	</ComboboxContent>
</Combobox>
```

This is where the libraries differ most:

- **Filtering.** React Aria compares text in the locale that the app sets, UI SDK in the language of the browser. Results
  from a server must not be filtered again. Proposal: options are filtered in the locale of the page, unless
  `filter="none"`
- **Loading.** The options suspend, so there is no `status` prop. The fallback only shows the first time. While someone
  types, `deferredQuery` from `useDeferredValue` keeps the previous options. Whether options can suspend inside the list
  of each library is not verified: React Aria plans a `LoadingBoundary` for it, and UI SDK has a `status` instead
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
4. Do we need `submitAction`? Decide with the first form that should not reset, or that validates more than html can
5. Can a control, like a radio group, change again while its `changeAction` is pending? React's examples allow it, and
   [Astryx](https://github.com/meta/astryx) blocks it for switches and checkboxes

## Next steps

1. Agree on the rules, and move them to `docs/ui.md` and `AGENTS.md`
2. Rename the props, define the variants, and add `<UiProvider>`, one pull request each, then rebase the prototype
3. Add a `<Button>` that shows when its form is pending, and use it in the contact form, which gives no feedback now.
   With React Aria, pressing Enter in a field can submit a form again while its button is pending, until
   [this fix](https://github.com/adobe/react-spectrum/pull/11172) is released
4. Implement the dialog with both libraries, with tests for its behavior
5. Implement the combobox with both libraries, and revise the rules with what it shows
