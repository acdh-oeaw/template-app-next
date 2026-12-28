# template-app-next

Template for Next.js apps at ACDH, using Bun.

## Getting started

```sh
bun install
bun run dev
```

`bun install` also creates `.env.local`, see [Environment variables](docs/development.md#environment-variables), and
generates route types. Features like search need [local services](docs/development.md#local-services).

In a new repository created from the template, ask an agent to set up the app, which follows the
[`template-setup` skill](.claude/skills/template-setup/SKILL.md): it asks which
[optional features](docs/optional-features.md) to keep, removes the others, and replaces the template's name and
metadata.

## Scripts

| Script                             | Purpose                                        |
| ---------------------------------- | ---------------------------------------------- |
| `bun run dev`                      | Start the development server                   |
| `bun run build`, `bun run start`   | Build and start the app                        |
| `bun lint`, `bun fmt`, `bun check` | Lint, format and type check                    |
| `bun test`                         | Run the unit tests                             |
| `bun run test:e2e`                 | Run the end-to-end tests                       |
| `bun run env:sync`                 | Add missing environment variables              |
| `bun run i18n:extract`             | Extract messages, which then need translations |

## Documentation

[`docs/`](docs/) describes how the app works, and [`AGENTS.md`](AGENTS.md) has the conventions for its code, also for
people.

- [Development](docs/development.md): environment variables, local services, end-to-end tests, CI and security headers
- [App shell](docs/app-shell.md): layout, navigation and color scheme
- [UI layer](docs/ui.md): components, and replacing the component library
- [Internationalization](docs/i18n.md): translations, localized urls, and apps in one language
- [Logging](docs/logging.md)
- [Deployment](docs/deployment.md): set up deployments, ingress, logs and traces, and the Docker image
- [Upgrading](docs/upgrading.md): updates from the template, and of patched dependencies
- [Optional features](docs/optional-features.md): add, remove and change them. Each has its own page in
  [`docs/features/`](docs/features/)

## License

The source code is licensed under the [MIT license](license.txt). Logos are not covered by it: they belong to their
respective owners, and are listed in the [license notice](assets/images/logos/license.txt). This applies to the files in
[`assets/images/logos/`](assets/images/logos/), and to the icons in `app/` and `public/`.

Add logos to that folder, and import them from there rather than putting them in `public/`. When adding an icon to
`app/` or `public/`, add it to the license notice.

Fonts are downloaded at build time, are not part of this repository, and are licensed under the
[SIL Open Font License](https://openfontlicense.org).
