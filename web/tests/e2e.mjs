// End-to-end check of the production bundle against the Auth and Firestore emulators,
// with two test accounts: `npm run test:e2e` (needs Java 21+ and `npx playwright install chromium`).
import assert from 'node:assert/strict';
import { execSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright';
import { preview } from 'vite';
import { addDays, todayKey } from '../src/lib/dates.ts';

const outDir = 'node_modules/.e2e-dist'; // never the folder that gets deployed
execSync(`npx vite build ${process.env.E2E_VITE_ARGS ?? ''} --outDir ${outDir} --emptyOutDir`, {
  stdio: 'inherit',
  env: { ...process.env, VITE_USE_EMULATORS: 'true' },
});
const server = await preview({ build: { outDir }, preview: { port: 4173, strictPort: true } });
const base = 'http://localhost:4173';
const browser = await chromium.launch();
const errors = [];
const shots = process.env.SHOTS;
if (shots) mkdirSync(shots, { recursive: true });
const shot = (page, name) => shots && page.screenshot({ path: `${shots}/${name}.png`, fullPage: true, animations: 'disabled' });

async function open(viewport) {
  const context = await browser.newContext({ viewport, timezoneId: 'Asia/Kolkata' });
  context.setDefaultTimeout(15_000);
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
}

async function signIn(page, email, password = 'test-pass-123') {
  await page.fill('[name=email]', email);
  await page.fill('[name=password]', password);
  await page.click('button[type=submit]');
}

/** In-app navigation, using the sidebar on wide screens and the bottom bar on phones. */
async function go(page, label) {
  await page.locator('.app').waitFor();
  const side = page.locator('.sidebar').getByRole('link', { name: label, exact: true });
  if (await side.isVisible()) return side.click();
  const bar = page.locator('.bottom-nav');
  if (['Home', 'Calendar', 'Progress', 'Together'].includes(label)) return bar.getByRole('link', { name: label }).click();
  await bar.getByRole('button', { name: 'More' }).click();
  await page.locator('.more-nav').getByRole('link', { name: label }).click();
}

const widget = (page, title) => page.locator(`[data-widget="${title}"]`);
const dialog = (page) => page.getByRole('dialog');
const button = (scope, name) => scope.getByRole('button', { name, exact: true });
const text = (locator, expected) => locator.filter({ hasText: expected }).first().waitFor();
const fitsScreen = (page) => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
// Lets queued writes reach the server before a full page load.
const settle = (page) => page.waitForTimeout(1200);
const step = (name) => console.log(`ok - ${name}`);

const documents = 'http://127.0.0.1:8080/v1/projects/demo-fitsync/databases/(default)/documents';
async function stored(path) {
  const body = await (await fetch(`${documents}/${path}`, { headers: { Authorization: 'Bearer owner' } })).json();
  return body.documents ?? [];
}
const names = async () => (await stored('users')).map((d) => d.fields.displayName.stringValue).sort();

try {
  /* ---------- Accounts ---------- */
  const a = await open({ width: 1280, height: 850 });
  const A = a.page;
  await A.goto(base);
  await A.waitForURL(`${base}/login`);
  await shot(A, '01-login');
  step('signed-out visitor is sent to sign in');

  await register(A, 'Asha', 'asha@example.com', '2500');
  await text(widget(A, 'Water'), 'of 2,500 ml');
  step('registration creates a profile');

  await settle(A);
  await A.reload();
  await A.getByRole('heading', { name: 'Hello, Asha' }).waitFor();
  const second = await a.context.newPage();
  await second.goto(base);
  await second.getByRole('heading', { name: 'Hello, Asha' }).waitFor();
  await second.close();
  step('session survives a reload and a new tab');

  await go(A, 'Settings');
  await button(A, 'Sign out').click();
  await A.waitForURL(`${base}/login`);
  await A.reload();
  await A.getByRole('heading', { name: 'Welcome back' }).waitFor();
  await signIn(A, 'asha@example.com', 'wrong-password');
  await A.getByText('Incorrect email or password.').waitFor();
  await signIn(A, 'asha@example.com');
  await A.waitForURL((url) => url.pathname !== '/login');
  await go(A, 'Home');
  await A.getByRole('heading', { name: 'Hello, Asha' }).waitFor();
  step('sign out ends the session; only the right password signs back in');

  /* ---------- Daily logging ---------- */
  await button(widget(A, 'Daily habits'), 'New habit').click();
  await dialog(A).locator('[name=name]').fill('Stretch');
  await button(dialog(A), 'Save').click();
  await button(A, 'Done: Stretch').click();
  await A.locator('[aria-label="Done: Stretch"][aria-pressed=true]').waitFor();
  await widget(A, 'Tasks').getByLabel('New task').fill('Buy shoes');
  await button(A, 'Add task').click();
  await button(A, 'Done: Buy shoes').click();
  await A.locator('[aria-label="Done: Buy shoes"][aria-pressed=true]').waitFor();
  step('habits and tasks can be created and completed');

  const water = widget(A, 'Water');
  await button(water, '250 ml').click();
  await text(water.getByTestId('water-total'), '250');
  await button(water, '250 ml').click();
  await text(water.getByTestId('water-total'), '500');
  await widget(A, 'Steps').getByLabel('Step count').fill('6400');
  await button(widget(A, 'Steps'), 'Save').click();
  await text(widget(A, 'Steps'), '6,400');
  const sleep = widget(A, 'Sleep');
  await sleep.locator('[name=bed]').fill('23:15');
  await sleep.locator('[name=wake]').fill('06:45');
  await button(sleep, 'Save sleep').click();
  await text(sleep.getByTestId('sleep-total'), '7h 30m');
  step('water, steps and overnight sleep are recorded');

  await button(widget(A, 'Food journal'), 'Add food').click();
  await dialog(A).locator('[name=food]').fill('Paneer bowl');
  await dialog(A).locator('[name=protein]').fill('18');
  await button(dialog(A), 'Add food').click();
  await text(widget(A, 'Food journal'), 'Paneer bowl');
  await button(widget(A, "Today's workout"), 'Log workout').click();
  await dialog(A).locator('[name=title]').fill('Push day');
  await dialog(A).locator('[name=minutes]').fill('45');
  await dialog(A).getByLabel('Exercise name').fill('Bench press');
  await button(dialog(A), 'Add exercise').click();
  await dialog(A).getByLabel('Bench press set 1 weight in kg').fill('40');
  await button(dialog(A), 'Save workout').click();
  await text(widget(A, "Today's workout"), 'Push day');
  step('food and a workout with sets are logged');
  await shot(A, '02-home');

  /* ---------- Customising Home ---------- */
  await button(A, 'Customize Home').click();
  await button(A, 'Remove Daily notes').click();
  await button(A, 'Add widget').click();
  await button(dialog(A), 'Protein').click();
  await button(A, 'Resize Water').click();
  await button(A, 'Hide Steps').click();
  const order = () => A.locator('[data-widget]').evaluateAll((all) => all.map((x) => x.dataset.widget));
  const before = await order();
  await button(A, 'Move Tasks').focus();
  await A.keyboard.press('Space');
  await A.waitForTimeout(200);
  await A.keyboard.press('ArrowLeft');
  await A.waitForTimeout(200);
  await A.keyboard.press('Space');
  await A.waitForTimeout(300);
  const after = await order();
  assert.notDeepEqual(after, before);
  await button(A, 'Done').click();
  await settle(A);
  await A.reload();
  await widget(A, 'Protein').waitFor();
  assert.equal(await widget(A, 'Daily notes').count(), 0);
  assert.equal(await widget(A, 'Steps').count(), 0);
  assert.match(await widget(A, 'Water').getAttribute('class'), /span-2/);
  assert.deepEqual(await order(), after.filter((t) => t !== 'Steps'));
  await text(widget(A, 'Water').getByTestId('water-total'), '500');
  step('widgets can be added, removed, resized, hidden and reordered, and stay that way');

  /* ---------- Calendar history ---------- */
  const yesterday = addDays(todayKey(), -1);
  await A.goto(`${base}/calendar?date=${yesterday}`);
  const total = A.getByTestId('water-total');
  await text(total, '0');
  await button(A, '500 ml').click();
  await text(total, '500');
  await settle(A);
  await A.reload();
  await text(total, '500');
  await A.locator(`[data-date="${todayKey()}"]`).click();
  await text(A.locator('.card'), 'Paneer bowl');
  await text(total, '500');
  await shot(A, '03-calendar');
  await button(A, 'Week').click();
  assert.equal(await A.locator('.calendar button').count(), 7);
  step('calendar edits an earlier day and keeps days separate');

  /* ---------- Habits, fitness, nutrition, progress ---------- */
  await go(A, 'Habits');
  await button(A, 'New habit').click();
  await dialog(A).locator('[name=name]').fill('Temporary');
  await button(dialog(A), 'Save').click();
  const temp = A.locator('[data-habit="Temporary"]');
  await button(temp, 'Edit').click();
  await dialog(A).locator('[name=category]').fill('Trial');
  await button(dialog(A), 'Save').click();
  await text(temp, 'Trial');
  await button(temp, 'Pause').click();
  await text(temp, 'Paused');
  await button(temp, 'Resume').click();
  await button(temp, 'Archive').click();
  await temp.waitFor({ state: 'detached' });
  await button(A.getByRole('group', { name: 'Filter' }), 'Archived').click();
  await button(temp, 'Restore').click();
  await button(A.getByRole('group', { name: 'Filter' }), 'Habits').click();
  await button(temp, 'Delete').click();
  await button(dialog(A), 'Delete permanently').click();
  await temp.waitFor({ state: 'detached' });
  await shot(A, '04-habits');
  step('habits can be edited, paused, archived, restored and deleted');

  await go(A, 'Fitness');
  await text(A.locator('.card'), '40 kg × 10');
  await A.getByLabel('Search exercises').fill('push');
  await A.locator('.library li').first().waitFor();
  await shot(A, '05-fitness');
  await go(A, 'Nutrition');
  await A.getByLabel('New meal category').fill('Pre-workout');
  await button(A, 'Add').click();
  await button(A, 'Add food').click();
  await dialog(A).locator('[name=meal]').selectOption('Pre-workout');
  await button(dialog(A), 'Close').click();
  await shot(A, '06-nutrition');
  step('fitness records, exercise search and custom meal categories work');

  await go(A, 'Progress');
  for (const title of ['Water', 'Sleep', 'Steps', 'Protein', 'Workout frequency', 'Habit consistency', 'Stretch']) {
    await A.locator(`[data-chart="${title}"] .recharts-bar-rectangle`).first().waitFor();
  }
  await shot(A, '07-progress');
  await button(A, 'Weekly').click();
  await A.locator('[data-chart="Water"] .recharts-bar-rectangle').first().waitFor();
  await button(A, 'Monthly').click();
  await A.locator('[data-chart="Water"] .recharts-bar-rectangle').first().waitFor();
  step('daily, weekly and monthly charts are drawn from the logged data');

  /* ---------- Two people ---------- */
  const b = await open({ width: 360, height: 760 });
  const B = b.page;
  await register(B, 'Ravi', 'ravi@example.com', '3000');
  assert.equal(await B.getByText('Stretch').count(), 0);
  assert.ok(await fitsScreen(B));
  await shot(B, '08-phone-home');
  step('a second account starts empty and separate');

  async function connect() {
    await go(A, 'Together');
    await button(A, 'Create code').click();
    const code = await A.getByTestId('invite-code').innerText();
    await go(B, 'Together');
    await B.locator('[name=code]').fill(code.toLowerCase());
    await button(B, 'Connect').click();
    await text(B.getByTestId('partner-section'), 'Asha');
    await text(A.getByTestId('partner-section'), 'Ravi');
  }

  await go(B, 'Together');
  await B.locator('[name=code]').fill('AAAA-BBBB-CCCC');
  await button(B, 'Connect').click();
  await B.getByRole('alert').waitFor();
  await connect();
  step('an invite code connects the two accounts, and a made-up code does not');

  const view = B.getByTestId('partner-section');
  assert.equal(await view.getByText('Stretch').count(), 0);
  assert.equal(await view.locator('.stats div').count(), 0);
  await A.getByLabel('Water', { exact: true }).click();
  await A.getByLabel('Stretch').click();
  await text(view.locator('.stats'), '500 / 2500 ml');
  await view.locator('[data-shared="Stretch"]').waitFor();
  step('nothing is visible until shared; shared items then appear');

  await go(A, 'Home');
  await button(widget(A, 'Water'), '250 ml').click();
  await text(view.locator('.stats'), '750 / 2500 ml');
  await button(A, 'Done: Stretch').click();
  await text(view.locator('[data-shared="Stretch"]'), 'To do');
  step('the partner sees changes live, without reloading');

  for (const secret of ['Buy shoes', 'Paneer bowl', 'Push day', '6,400']) assert.equal(await view.getByText(secret).count(), 0, secret);
  assert.ok(await fitsScreen(B));
  await shot(B, '09-phone-together');
  await go(B, 'Progress');
  await button(B, 'Together').click();
  await B.locator('[data-chart="Water"] .recharts-bar-rectangle').first().waitFor();
  assert.ok(await fitsScreen(B));
  await shot(B, '10-phone-progress');
  await go(B, 'Together');
  await go(A, 'Together');
  await A.getByLabel('Water', { exact: true }).click();
  await view.locator('.stats div').first().waitFor({ state: 'detached' });
  step('unshared data stays private, and turning sharing off removes it');

  const [pair] = await stored('pairs');
  const pairId = pair.name.split('/').pop();
  const members = pair.fields.members.arrayValue.values.map((v) => v.stringValue);
  await button(view, 'Disconnect').click();
  await button(dialog(B), 'Disconnect').click();
  await button(B, 'Create code').waitFor();
  await button(A, 'Create code').waitFor();
  await settle(A);
  assert.equal((await stored('pairs')).length, 0);
  for (const uid of members) {
    assert.equal((await stored(`pairs/${pairId}/members/${uid}/days`)).length, 0);
    assert.equal((await stored(`pairs/${pairId}/members`)).length, 0);
  }
  step('disconnecting ends access and leaves no shared copies');

  /* ---------- Phone layout and themes ---------- */
  for (const label of ['Home', 'Calendar', 'Progress', 'Together', 'Habits', 'Fitness', 'Nutrition', 'Settings']) {
    await go(B, label);
    await B.locator('.content h1').waitFor();
    assert.ok(await fitsScreen(B), `${label} scrolls sideways`);
  }
  await go(A, 'Home');
  await A.setViewportSize({ width: 390, height: 844 });
  for (const label of ['Home', 'Calendar', 'Progress', 'Habits', 'Fitness', 'Nutrition']) {
    await go(A, label);
    await A.locator('.content h1').waitFor();
    await A.waitForTimeout(300);
    assert.ok(await fitsScreen(A), `${label} with data scrolls sideways`);
    await shot(A, `11-phone-${label.toLowerCase()}`);
  }
  await A.setViewportSize({ width: 1280, height: 850 });
  step('every page fits a phone screen');

  await go(A, 'Home');
  await button(A.locator('.sidebar'), 'Dark mode').click();
  await A.locator('html[data-theme=dark]').waitFor();
  await shot(A, '12-home-dark');
  await settle(A);
  await A.reload();
  await A.locator('html[data-theme=dark]').waitFor();
  step('the theme choice is saved');

  /* ---------- Password reset and deletion ---------- */
  const c = await open({ width: 360, height: 740 });
  await c.page.goto(`${base}/reset`);
  await c.page.fill('[name=email]', 'asha@example.com');
  await c.page.click('button[type=submit]');
  await c.page.getByText('a reset link is on its way').waitFor();
  const codes = await (await fetch('http://127.0.0.1:9099/emulator/v1/projects/demo-fitsync/oobCodes')).json();
  assert.ok(codes.oobCodes.some((x) => x.email === 'asha@example.com' && x.requestType === 'PASSWORD_RESET'));
  step('password reset is requested');

  await connect();
  assert.deepEqual(await names(), ['Asha', 'Ravi']);
  await go(B, 'Settings');
  await B.getByText('Delete account', { exact: true }).click();
  await B.fill('[name=deletePassword]', 'wrong-password');
  await button(B, 'Delete my account').click();
  await B.getByText('Incorrect email or password.').waitFor();
  assert.deepEqual(await names(), ['Asha', 'Ravi']);
  await B.fill('[name=deletePassword]', 'test-pass-123');
  await button(B, 'Delete my account').click();
  await B.waitForURL(`${base}/login`);
  assert.deepEqual(await names(), ['Asha']);
  assert.equal((await stored('pairs')).length, 0);
  await signIn(B, 'ravi@example.com');
  await B.getByText('Incorrect email or password.').waitFor();
  await go(A, 'Together');
  await button(A, 'Create code').waitFor();
  await go(A, 'Home');
  await text(widget(A, 'Water').getByTestId('water-total'), '750');
  step('deleting an account removes its data and connection, and nobody else\'s');

  assert.deepEqual(errors, []);
  step('no page errors');
} catch (error) {
  // Print what each open page showed, so a failure on CI can be understood.
  for (const context of browser.contexts())
    for (const page of context.pages()) console.log(`--- ${page.url()}\n${(await page.locator('body').innerText().catch(() => '')).slice(0, 1500)}`);
  throw error;
} finally {
  await browser.close();
  await server.httpServer.close();
}
