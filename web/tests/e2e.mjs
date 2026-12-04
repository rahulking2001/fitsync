// End-to-end check of the production bundle against the Auth and Firestore emulators:
// `npm run test:e2e` (needs Java 21+ and `npx playwright install chromium`).
import assert from 'node:assert/strict';
import { execSync } from 'node:child_process';
import { chromium } from 'playwright';
import { preview } from 'vite';

const outDir = 'node_modules/.e2e-dist'; // never the folder that gets deployed
execSync(`npx vite build --outDir ${outDir} --emptyOutDir`, {
  stdio: 'inherit',
  env: { ...process.env, VITE_USE_EMULATORS: 'true' },
});
const server = await preview({ build: { outDir }, preview: { port: 4173, strictPort: true } });
const base = 'http://localhost:4173';
const browser = await chromium.launch();
const errors = [];

async function open(viewport) {
  const context = await browser.newContext({ viewport });
  const page = await context.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  return { context, page };
}

async function register(page, name, email, water) {
  await page.goto(`${base}/register`);
  await page.fill('[name=displayName]', name);
  await page.fill('[name=waterGoalMl]', water);
  await page.fill('[name=email]', email);
  await page.fill('[name=password]', 'test-pass-123');
  await page.fill('[name=confirmPassword]', 'test-pass-123');
  await page.click('button[type=submit]');
  await page.getByRole('heading', { name: `Hello, ${name}` }).waitFor();
  await page.getByText('Not saved to the server yet').waitFor({ state: 'detached' });
}

const step = (name) => console.log(`ok - ${name}`);

try {
  const a = await open({ width: 1280, height: 800 });
  await a.page.goto(base);
  await a.page.waitForURL(`${base}/login`);
  step('signed-out visitor is sent to sign in');

  await register(a.page, 'Asha', 'asha@example.com', '2500');
  await a.page.getByText('2,500 ml').waitFor();
  step('registration saves a profile');

  await a.page.reload();
  await a.page.getByRole('heading', { name: 'Hello, Asha' }).waitFor();
  const second = await a.context.newPage();
  await second.goto(base);
  await second.getByRole('heading', { name: 'Hello, Asha' }).waitFor();
  await second.close();
  step('session survives a reload and a new tab');

  await a.page.getByRole('button', { name: 'Sign out' }).click();
  await a.page.waitForURL(`${base}/login`);
  await a.page.reload();
  await a.page.getByRole('heading', { name: 'Welcome back' }).waitFor();
  step('sign out ends the session');

  await a.page.fill('[name=email]', 'asha@example.com');
  await a.page.fill('[name=password]', 'wrong-password');
  await a.page.click('button[type=submit]');
  await a.page.getByText('Incorrect email or password.').waitFor();
  await a.page.fill('[name=password]', 'test-pass-123');
  await a.page.click('button[type=submit]');
  await a.page.getByRole('heading', { name: 'Hello, Asha' }).waitFor();
  step('wrong password is refused, correct password signs in');

  const b = await open({ width: 360, height: 740 });
  await register(b.page, 'Ravi', 'ravi@example.com', '3000');
  assert.equal(await b.page.getByText('Asha').count(), 0);
  assert.ok(await b.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  step('a second user has a separate profile and fits a phone screen');

  const c = await open({ width: 360, height: 740 });
  await c.page.goto(`${base}/reset`);
  await c.page.fill('[name=email]', 'asha@example.com');
  await c.page.click('button[type=submit]');
  await c.page.getByText('a reset link is on its way').waitFor();
  const codes = await (await fetch('http://127.0.0.1:9099/emulator/v1/projects/demo-fitsync/oobCodes')).json();
  assert.ok(codes.oobCodes.some((x) => x.email === 'asha@example.com' && x.requestType === 'PASSWORD_RESET'));
  step('password reset is requested');

  // Ravi deletes his own account; Asha must be unaffected.
  const profiles = async () => {
    const url = 'http://127.0.0.1:8080/v1/projects/demo-fitsync/databases/(default)/documents/users';
    const body = await (await fetch(url, { headers: { Authorization: 'Bearer owner' } })).json();
    return (body.documents ?? []).map((d) => d.fields.displayName.stringValue).sort();
  };
  assert.deepEqual(await profiles(), ['Asha', 'Ravi']);
  await b.page.getByText('Delete account', { exact: true }).click();
  await b.page.fill('[name=deletePassword]', 'wrong-password');
  await b.page.getByRole('button', { name: 'Delete my account' }).click();
  await b.page.getByText('Incorrect email or password.').waitFor();
  assert.deepEqual(await profiles(), ['Asha', 'Ravi']);
  step('account deletion refuses a wrong password');

  await b.page.fill('[name=deletePassword]', 'test-pass-123');
  await b.page.getByRole('button', { name: 'Delete my account' }).click();
  await b.page.waitForURL(`${base}/login`);
  assert.deepEqual(await profiles(), ['Asha']);
  await b.page.fill('[name=email]', 'ravi@example.com');
  await b.page.fill('[name=password]', 'test-pass-123');
  await b.page.click('button[type=submit]');
  await b.page.getByText('Incorrect email or password.').waitFor();
  await a.page.reload();
  await a.page.getByRole('heading', { name: 'Hello, Asha' }).waitFor();
  step('deletion removes only that user\'s profile and login');

  assert.deepEqual(errors, []);
  step('no page errors');
} finally {
  await browser.close();
  await server.httpServer.close();
}
