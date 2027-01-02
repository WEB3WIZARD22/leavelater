<img src="public/icon.svg" width="96" alt="LeaveLater logo: a house that is also a queue ticket, with clock hands">

# LeaveLater

**An honest waiting line for clinics.** You take a number at home, you leave when your turn is near, and nobody can jump
the line in secret.

- **Try it:** [the demo](https://leavelater.amplify.app/demo) shows a whole morning in about a minute. You need no account.
- **Watch it:** [the video](https://youtu.be/ZxUSiwqpdHk), 2 and a half minutes.
- **Read it:** [the story behind it](https://builder.aws.com/content/3OK54YI0KXUR6EGJJnodfzUbD7G/leavelater-a-clinic-line-that-nobody-can-jump-in-secret), on AWS Builder Center.
- **Use it:** [open a line for your clinic](https://leavelater.amplify.app/staff). It is free.

## The problem

In many public clinics, whoever comes first is seen first. So people come before sunrise, write their name on a paper list
and wait for hours. Then somebody who knows a worker walks in before them, and they can't prove anything. The sources are
in [PRD.md](PRD.md).

## How it works

1. The receptionist opens the line in the morning.
2. Patients choose the clinic from a list, or open its link, and press **Get my number** at home. They give no name and no phone number.
3. The phone says when to be at the clinic and when to leave home. It looks at the people before you, the speed of the
   line today and your trip.
4. At the gate, you scan a code. Only people who are really there are called.
5. Every ticket has a secret code. The desk scans it from your phone, or you say it. Only the desk sees the same code, so
   nobody can say that your number is theirs.
6. If the staff move somebody, everybody in the line sees it at once, with the reason.

Every third number is kept for people who come without a smartphone.

If the clinic is late or can't see everybody, one press tells the whole line: a break, or another day. On the new day,
the people who waited go first, in the same order and with the same secret code.

## Why the line is honest

The rules are in the database and not only in the website. The website can't get around them, and neither can the
clinic's account:

- A change of order without a reason is refused.
- The database writes the public record itself. Nobody writes it by hand.
- A line of the record can't be changed or deleted. Whole days are deleted after 30 days, for privacy.

A patient can also write a note for the doctor. It stays on the phone and is never sent, so no illness is ever saved online.

The tests in [tests/rules.test.mjs](tests/rules.test.mjs) and [tests/days.test.mjs](tests/days.test.mjs) try to break each of these rules. The rules are in
[migrations/](migrations).

## What it can't do

- Staff can still let somebody into the room without using the app. But then the number on the phones does not match, and
  people can ask.
- Somebody with two phones can get two numbers.
- The time to leave is a guess. It gets better during the day.
- Messages on the phone work only while the page stays open. If the clinic moves the line to another day, the phone shows
  it when the page is opened. The clinic also gets a ready text for WhatsApp.
- Whoever runs the whole system could publish new rules. That is why the code is public.

**LeaveLater is not for emergencies.** In an emergency, go straight to the emergency ward.

## Run it on your computer

You need [Node.js](https://nodejs.org) 24 or newer. You need no account.

```
npm install
npm test
```

To open the website with a pretend clinic, use two windows:

```
node tests/pretend-clinic.mjs
```

```
npm run dev
```

Then open http://localhost:5190. The first window shows the email for the staff page. Any password of 8 letters works there.

## Put your own copy online

You need an AWS account and the [AWS CLI](https://aws.amazon.com/cli/). The free plan is enough.

```
aws login
aws amplifygen3 create --name my-leavelater
aws amplifygen3 deploy --app my-leavelater
```

Check after `create` that `amplify.jsonc` still has the line `"spa_fallback": "/index.html"`. Without it, links such as
`/demo` don't open.

`node tests/online/hundred.mjs` then lets 100 phones ask for a number at the same moment. It makes a test clinic in the
preview database.

## How it is built

| Part            | What it does                                                                         |
| --------------- | ------------------------------------------------------------------------------------ |
| AWS Amplify     | Hosts the website, the Postgres database and the staff sign-in, on the free plan     |
| `migrations/`   | The rules of the line, in the database                                               |
| `src/`          | The website: React and TypeScript                                                    |
| `tests/`        | The tests. They run the real rules on a small Postgres inside Node                   |
| `docs/`         | Proof that the Amplify skill of the AWS Agent Toolkit was installed, and its use     |
| `amplify.jsonc` | The settings for AWS Amplify                                                         |

The free database answers only a few phones at the same moment. The others get "busy", wait a short random time and ask
again ([src/call.ts](src/call.ts)). In our test, all 100 phones had their own number after about 5 seconds.

## License

[MIT](LICENSE)
