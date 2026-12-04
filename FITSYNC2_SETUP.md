# FitSync 2.0 setup (Stage 1)

FitSync 2.0 lives in `web/` (React, TypeScript, Vite, Firebase). The original Flask app
(`app/`, `run.py`, the data scripts) is unchanged and still runs as before.

Everything here works on the free **Spark** plan. Do not add a billing account.

## 1. Firebase console (https://console.firebase.google.com, project `fitsync-e55a0`)

1. **Authentication**: Build > Authentication > Get started > Sign-in method >
   **Email/Password** > enable the first switch only > Save. Leave Google and all other
   providers off. Leave "Email link" off.
2. **Firestore**: Build > Firestore Database > Create database > Standard edition >
   database ID `(default)` > location `asia-south1` (Mumbai; cannot be changed later) >
   **Start in production mode**.
3. **Publish the rules**: Firestore Database > Rules > delete what is there > paste the whole
   of `firestore.rules` > Publish. Repeat this whenever that file changes.
   Never use test-mode rules.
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

## 4. Who can register

Anyone who finds the site can create an account. The rules only let them reach their own
profile. Sharing between the two of you will require an invitation (a later stage).

## 5. Tests

GitHub Actions (`.github/workflows/ci.yml`) builds the app and tests the rules and the login
flows against local emulators. It uses no secrets and deploys nothing. On a fork, open the
**Actions** tab once and enable workflows.

To run on your own computer (Node 22.12+, Java 21+):

```
cd web
npm ci
npm run build
npm run test:rules
npx playwright install chromium
npm run test:e2e
```

## 6. Deployment

Not done yet. `firebase.json` is ready for Firebase Hosting; deployment steps come in a later
stage, after sign-up has been checked against the real project.

## Not in Stage 1

Account deletion, profile editing, two-person groups, widgets, trackers, calendar, analytics.

## Known dependency warnings

`npm audit` reports advisories in `@grpc/grpc-js`, used only by Firestore's Node.js build
(not the browser bundle), and in the `firebase-tools` development tool. The suggested forced
fix would downgrade Firebase, so it has not been applied.
