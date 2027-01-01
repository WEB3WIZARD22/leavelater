# LeaveLater

An honest waiting line for clinics. You take a number at home, you leave when your turn is near, and nobody can jump the
line in secret.

We are still building it. The plan is in [PRD.md](PRD.md).

## Run it

You need Node.js 24 or newer.

```
npm install
npm test
npm run build
```

To try the pages with a pretend clinic, run `node tests/pretend-clinic.mjs` and, in a second window, `npm run dev`.

`npm test` checks the rules of the line on a small Postgres that runs inside Node. It needs no account and no internet.

## Where things are

| Folder          | What it has                                                                 |
| --------------- | --------------------------------------------------------------------------- |
| `migrations/`   | The rules of the line. The database itself refuses a secret change.         |
| `src/`          | The website                                                                 |
| `tests/`        | The tests, and `tests/online/`: 100 phones that ask for a number together   |
| `docs/`         | Proof that the Amplify skill of the AWS Agent Toolkit was installed         |
| `amplify.jsonc` | The settings for AWS Amplify                                                |

LeaveLater is not for emergencies. In an emergency, go straight to the emergency ward.

License: [MIT](LICENSE)
