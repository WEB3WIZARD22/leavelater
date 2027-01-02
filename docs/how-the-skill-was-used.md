# Where the Amplify skill was used

[agent-toolkit-proof.txt](agent-toolkit-proof.txt) shows that the `aws-amplify` skill of the AWS Agent Toolkit was installed
before the first line of this app was written. It was then used to build these parts:

| Part | Where to see it |
| --- | --- |
| The app on AWS Amplify: website, database and sign-in together, on the free plan | [amplify.jsonc](../amplify.jsonc) |
| The rules of the line in the Postgres database, with locked tables and a few public functions | [migrations/](../migrations) |
| The sign-in of the clinics, and a new password by email | [src/clinic.ts](../src/clinic.ts), [src/Staff.tsx](../src/Staff.tsx) |
| Asking again politely when the free database answers "busy" (429) | [src/call.ts](../src/call.ts) |
| Two separate copies: a test address (preview) and the final address (production) | The commands in the [README](../README.md) |
