# LeaveLater PRD

January 1, 2027. Approved by the project owner on January 1, 2027.

**LeaveLater is an honest waiting line for clinics.** You take a number at home, you leave when your turn is near, and
nobody can jump the line in secret.

We plan to enter it in the AWS competition
[Amplify Your Ideas](https://builder.aws.com/build/hackathons/f6996585-e410-3e91-911c-cffaf779e7ae), in the category
**Social good**. It closes on January 16, 2027 at 8:59 AM Nigerian time.

## The problem

Mama Tolu has to see a doctor. She leaves home at 4 AM, because whoever comes first is seen first. She writes her name
on a paper list and waits for hours. She is afraid to go and eat, because she may lose her place. Then somebody who knows
a worker there walks in before her. She can't prove anything.

Mama Tolu is an example, but the problem is real:

1. **People wait for hours.** In April 2026, Daily Trust reported that patients wait
   [five to seven hours on average](https://dailytrust.com/long-waits-staff-shortage-crisis-in-public-hospitals-worsens/)
   before they see a doctor in major public hospitals in Abuja, Kano, Rivers and Lagos.
2. **People jump the line.** In a [2025 study](https://www.ijhpm.com/article_4713_007d4a1214289aea09b9759ae1324e96.pdf),
   1,659 people in two Nigerian states were asked about public health care. 13% reported queue jumping, where people who
   know the health workers go first.
3. **Paper can be cheated.** In a [2014 newspaper investigation](https://isaiahakomor.blogspot.com/2014/04/lagos-hospital-where-patients-queue.html?m=1)
   about one Lagos hospital, patients came as early as 4:30 AM to pick numbers from a sheet. Some said that workers took
   money to keep numbers for people. An official disputed this.

## Is it a Nigerian problem or an international one?

**It is international. We start with Nigeria, because we know it best.**

- A [review from South Africa](https://journals.plos.org/plosone/article?id=10.1371%2Fjournal.pone.0299253) says that
  most low- and middle-income countries are far from seeing patients within 30 minutes of their appointment. Several
  studies found waits of 2 to 4 hours before seeing a doctor.
- In a [2026 study from Saudi Arabia](https://www.frontiersin.org/journals/digital-health/articles/10.3389/fdgth.2026.1917318/xml),
  poorer patients said that an online booking app mostly helps people with good phones and good internet.

So we tell the story of one person in Nigeria, and we build the app so that a clinic in any country can use it. We do not
say that the whole Nigerian health system is bad. The app does not replace doctors, and it cannot make them faster. It
makes the waiting fair, and it lets people wait at home.

## Who uses it

| Person                                       | What they need                                     |
| -------------------------------------------- | -------------------------------------------------- |
| **Patient with a phone** (Mama Tolu)         | Wait at home, come on time, not be cheated         |
| **Patient without a smartphone** (Baba Musa) | The same fair chance as people with phones         |
| **Receptionist** (Sister Bisi)               | Less shouting at the desk, and a list that is easy |
| **Judge or visitor**                         | Try the whole app in one minute, without an account |

All three names are examples.

## What makes it special

We studied ScanQueue, Waitwhile, WaitWell, Skiplino, NextMe, WaitWay and NoQueue on January 1, 2027. Many things already
exist: joining from home, no download, and calling the next person when somebody is absent. We say this openly.

On the pages we read, we found none of the first three points below:

1. **Nobody can jump the line in secret.** When the staff move somebody, everybody in the line sees it on their phone,
   with a reason. This is the most important part of the app.
2. **Only people who are really there are called.** You scan a code at the gate when you arrive.
3. **It tells you when to leave home,** and not only your number.
4. **Some numbers are kept for people who come in person,** so that people without smartphones are not pushed out.
5. **It is free for a busy clinic.** The free plans we found stop at 10 people a day (ScanQueue) or 50 a month (Waitwhile).

> Other apps make the line digital. LeaveLater makes it honest.

## How it works

### The clinic

1. The receptionist makes one free account and gives the name of the clinic. This happens once.
2. The app makes a link to share on WhatsApp, and a poster with a code for the gate.
3. Every morning, the receptionist opens the list: for example, 60 numbers, about 8 minutes for each patient.
4. The receptionist presses **Next** to call the next person.

### The patient

1. Mama Tolu opens the link and presses **Get my number**. She gets number 14. She needs no account and gives no name.
2. She says how long her trip takes, for example 40 minutes.
3. Her phone shows: "Number 5 is inside now. Leave home at about 8:50."
4. She arrives and scans the code at the gate. The app now knows that she is there.
5. Her phone shows: "It's your turn. Please go in." She says the secret code on her ticket, and the desk sees the same one.

## The rules of the line

1. **Numbers are given in order.** Nobody can choose a number. Two people can never get the same one.
2. **One phone gets one number a day** at each clinic.
3. **Every third number is kept for people who come in person** (3, 6, 9 and so on). The receptionist gives it to them
   and writes it on a piece of paper. Numbers that nobody takes can be opened for everybody, and the line shows this.
4. **Next always calls the lowest number that is at the clinic.** Somebody who is still at home is passed over, and the
   next person who is there goes in.
5. **If you come late, you don't lose the day.** You go in after the next 3 people.
6. **If you are called and don't come,** you also move back 3 places. The second time, your number is closed.
7. **You can give your number back** if you don't need it.
8. **When all numbers are gone, the list is closed.** The page says so, and nobody travels for nothing.
9. **Every number has a secret code of 4 digits.** Only the phone that took the number and the desk see it. It proves whose
   number it is. The desk can scan it from the phone.
10. **A break:** the clinic says when the line goes on, and every phone counts from then.
11. **Another day:** if the clinic can't see everybody, all people who wait move together. They keep their order and their
    secret code, and they go first on the new day. Everybody sees it in the record.
12. **My note for the doctor:** you can write down what you want to say. It stays on your phone. The clinic doesn't get it,
    because nobody might read it in time, and because an illness is private.

Rules 9 to 11 come from our first tester (2 January 2027). So does the list of clinics: a patient chooses the clinic by its
name and needs no code. A clinic can hide itself from the list.

## The honest line

Every clinic has a public page with the line of today. It shows numbers only, never names.

The staff can still change the line, because a very sick person must go first. But they have to choose a reason, and
everybody sees it at once:

> 9:12 AM. Number 31 moved to the front. Reason: urgent care.

- The reasons are: urgent care, came late, did not come, opened numbers, and correcting a mistake.
- Nobody can delete or change a line of this record, not even the clinic. The database must refuse it.
- At the end of the day, the page shows how many people were seen and how many times somebody was moved.

## What we can't promise

We say these things on the website and in the article:

- Staff can still let somebody into the room without using the app. But then the people who wait can see that the number
  on their phone does not match, and they can ask.
- Somebody can use two phones to get two numbers.
- Somebody can say "I'm here" from home with a photo of the gate code. It doesn't help them: they are called, they are
  not there, and they move back.
- The time to leave is a guess. It gets better during the day, because the app measures how fast the line moves.
- **LeaveLater is not for emergencies.** In an emergency, people must go straight to the emergency ward.

## Privacy

- We never ask for a name, a phone number, an illness or an exact location.
- The public page shows only numbers.
- The time of the trip stays on the patient's phone.
- Old lists are deleted after 30 days.

## The screens

1. **Front page:** what it is, and two buttons: "Try a busy morning" and "Open a line for my clinic".
2. **My number:** my place, when to leave, and "I'm here".
3. **Staff page:** one big **Next** button, the line, and "Move someone".
4. **Public line:** the numbers of today and the honest record.
5. **Gate poster:** a page to print.

All screens must work on a small phone and with slow internet. If the internet stops, the phone shows the last known line
and says how old it is.

## "Try a busy morning"

Judges and visitors can't wait five hours in a clinic. So the front page has a demo with an invented clinic and invented
patients, where a whole morning passes in about one minute. The visitor gets a number, sees the line move, and sees what
happens when the staff move somebody. It needs no account. We always say that it is a demo.

## Not in this version

- Names, medical records, payments and bookings with a doctor.
- SMS and WhatsApp messages, because they cost money.
- Class attendance, banks, offices and religious places. The same line can work there later. We finish one thing first.
- A chat with AI.
- An app to download.

## How we know that it works

- 100 people press "Get my number" at the same moment, and nobody gets the same number.
- A test tries to change the line without leaving a record, and fails.
- A stranger can't press **Next** in somebody else's clinic.
- At least 3 people who have never seen the app can take a number and arrive without our help.
- The app costs $0 a month.

If a real receptionist or nurse tries it, we write down what they say, also when it is bad. We never invent users or numbers.

## How we build it

| Date         | Part                                                                      |
| ------------ | ------------------------------------------------------------------------- |
| January 2    | Put an empty page online, to be sure that the AWS account allows it       |
| January 3–4  | The rules of the line, with tests                                         |
| January 5–6  | The patient's page and the staff page                                     |
| January 7    | The gate code, and coming late                                            |
| January 8    | The honest record                                                         |
| January 9    | When to leave, and messages on the phone                                  |
| January 10   | "Try a busy morning"                                                      |
| January 11   | At least 3 people try it, and we fix what they find                       |
| January 12   | The video                                                                 |
| January 13   | The article                                                               |
| January 14   | Send it in. January 15 is kept free for problems.                         |

We finish and test one part before we start the next.

It runs on the new AWS Amplify: the website, the database and the staff sign-in are all there. The free plan has limits,
and the app is paused when it passes them, but AWS does not send a bill for it. We measure early how much a full clinic
day uses, because a page that asks for news too often can use up the free month.

## What the competition asks for

- [ ] A live app on the free plan of AWS Amplify
- [ ] Proof that the Amplify skill of the AWS Agent Toolkit was installed and used to build it
- [ ] Public code on GitHub, with a README and an open license
- [ ] A video under 3 minutes on YouTube or Vimeo, **with a spoken sentence** that names the competition, and with
      #AWSAmplifyCompetition at the start of the description
- [ ] An article of at least 500 words on AWS Builder Center: the problem, the "aha" moment, a tip, what we learned, what
      we would do differently, and what the app costs
- [ ] The tag #social-good

## The biggest risks

1. **The AWS account does not allow an Amplify app.** Some people in the competition had this problem. We test it first.
2. **Messages on a locked phone may not arrive.** On an iPhone, the page must first be added to the home screen. So the
   page itself always shows the time to leave, and the message is only extra help.
3. **Clinics may not want an honest line.** The article says this openly. We talk about clinics that want less fighting at
   the desk, and we ask at least one person who works in a clinic.

## Still to decide

- Which GitHub account we use.
- Who says the one sentence in the video.
