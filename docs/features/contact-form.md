# Contact form

[`app/[locale]/contact/`](../../app/[locale]/contact/) is an example of the [layering in `AGENTS.md`](../../AGENTS.md#services): the
server action validates, rate limits and translates, and calls `sendContactMessage()` from
[`services/contact/`](../../services/contact/), which sends the mail with nodemailer, through the `Mailer` from
[`lib/mail/`](../../lib/mail/). A hidden honeypot field catches simple bots. The limit of 5 messages per hour for each
address is off until the deployment [turns on rate limits by address](../deployment.md#rate-limiting).

The `EMAIL_*` variables default to the smtp server of the ÖAW, which accepts mail from the ACDH cluster without
credentials, and sends from `noreply@oeaw.ac.at`.

Deployments need the recipient, for each environment, so that messages from development don't go to the real inbox:

```sh
gh variable set CONTACT_FORM_RECIPIENT --env production --body <email>
gh variable set CONTACT_FORM_RECIPIENT --env development --body <email>
gh variable set CONTACT_FORM_RECIPIENT --env preview --body <email>
```

The end-to-end test of the contact form checks the mail it sends with the api of Mailpit, so start it before
`bun run test:e2e`, see [Local services](../development.md#local-services).
