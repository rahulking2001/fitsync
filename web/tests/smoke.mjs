// Read-only checks of the deployed site. Creates no accounts and writes no data.
import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const base = process.argv[2] ?? 'https://fitsync-e55a0.web.app';
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 360, height: 780 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  for (const [path, heading] of [['/login', 'Welcome back'], ['/register', 'Create your account'], ['/reset', 'Reset your password']]) {
    await page.goto(base + path);
    await page.getByRole('heading', { name: heading }).waitFor();
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    console.log(`ok - ${path} loads and fits a phone screen`);
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}

if (base.endsWith('.web.app')) {
  // A signed-out read must be refused. A 404 would mean the database does not exist.
  const url = 'https://firestore.googleapis.com/v1/projects/fitsync-e55a0/databases/(default)/documents/users/smoke-check';
  assert.equal((await fetch(url)).status, 403);
  console.log('ok - real database exists and refuses signed-out reads');
}
