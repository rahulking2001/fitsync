# FitSync 2.0

FitSync 2.0 lives in `web/` (React, TypeScript, Vite, Firebase). The original Flask app
(`app/`, `run.py`, the data scripts) is unchanged and still runs as before.

Everything here works on the free **Spark** plan. Do not add a billing account.

## What it does

Home with customisable widgets, habits, tasks and custom trackers, water, steps, sleep, notes,
food and protein, workouts and personal records, a month and week calendar with editable history,
daily, weekly and monthly charts, and a private two-person connection with live sharing.

## 1. Firebase console (https://console.firebase.google.com, project `fitsync-e55a0`)

1. **Authentication**: Build > Authentication > Get started > Sign-in method >
   **Email/Password** > enable the first switch only > Save. Leave Google and all other
   providers off. Leave "Email link" off.
2. **Firestore**: Build > Firestore Database > Create database > Standard edition >
   database ID `(default)` > location `asia-south1` (Mumbai; cannot be changed later) >
   **Start in production mode**.
3. **Rules**: published automatically by deployment (section 6). Never use test-mode rules.
4. **Web app**: Project settings > General > Your apps. The app is already registered and its
   configuration is in `web/src/firebase/config.ts`. These values are public identifiers,
   not passwords. Never commit a service account key.

## 2. Password reset

Uses Firebase's built-in email and hosted reset page; no setup is required. The wording can be
edited under Authentication > Templates. Check the spam folder. The reset page may accept
passwords shorter than the app's 8-character minimum; to enforce a minimum everywhere, set a
password policy under Authentication > Settings, if your project offers it.

## 3. Email verification

Not enabled. Accounts work immediately and no rule requires a verified address.

## 4. Who can register and what a partner sees

Anyone who finds the site can create an account. The rules only let them reach their own data.
Two accounts connect with a single-use code (Together page) that expires after 7 days. Everything
starts private. A partner can only read the summaries you switch on, for the last 31 days; notes,
food names, sleep times and your private records are never copied to them.

## 5. Tests

GitHub Actions (`.github/workflows/ci.yml`) builds the app, runs the logic tests, and tests the
rules and a two-account walkthrough against local emulators. Tests use no secrets; deployment is described in section 6. On a fork, open the
**Actions** tab once and enable workflows.

To run on your own computer (Node 22.12+, Java 21+):

```
cd web
npm ci
npm run build
npm run test:unit
npm run test:rules
npx playwright install chromium
npm run test:e2e
```

## 6. Deployment

`.github/workflows/ci.yml` deploys Hosting and the Firestore rules after the tests pass, once
this one-time authorisation is in place:

1. Google Cloud console > IAM & Admin > Service accounts (project `fitsync-e55a0`) > Create
   service account, with these roles: Firebase Hosting Admin, Firebase Rules Admin,
   Service Usage Consumer, Service Account User.
2. Open it > Keys > Add key > JSON. A file downloads.
3. GitHub fork > Settings > Secrets and variables > Actions > New repository secret, named
   `FIREBASE_SERVICE_ACCOUNT`, containing the whole file. Then delete the downloaded file.

The key is a real password for your project: never commit it or paste it into a chat.
Pushing to `fitsync-firebase-migration` then deploys to https://fitsync-e55a0.web.app.

## Account deletion

Settings > Delete account, after re-entering the password. The connection and shared copies are
removed first, then invitations, trackers and daily records, then the profile and login. Deleting
the profile requires a sign-in from the last 5 minutes. Another device that is still signed in
could recreate data for up to an hour. Every new kind of data must add its cleanup to
`deleteUserData` in `web/src/data/store.ts`.

## Changing the app

- Database writes: `web/src/data/store.ts`. Matching validation: `firestore.rules`.
- New Home widget: see the comment at the top of `web/src/widgets/registry.tsx`.
- Exercise and food lists: generated from the original app by `web/scripts/extract_seed.py`.

## Limitations

- Reminders appear only while FitSync is open in the browser (no free push server).
- Needs a connection; there is no offline copy stored on the device.
- Home and streaks load the last 120 days; Calendar, Progress and Fitness load older data on demand.
- Steps are typed in by hand. Protein is entered by you, because the food list has none.
- Profile pictures are small images stored with the profile (no file storage on this plan).
- Dates use the Asia/Kolkata time zone.
- Not carried over from the Flask app: AI coach, badges, calorie calculator, calories burned,
  and existing SQLite data.

## Known dependency warnings

`npm audit` reports advisories in `@grpc/grpc-js`, used only by Firestore's Node.js build
(not the browser bundle), and in the `firebase-tools` development tool. The suggested forced
fix would downgrade Firebase, so it has not been applied.
