// Read-only production smoke checks. Node.js 24 + Playwright 1.62.1.
// Optional environment variables configure an isolated installed browser and profile.
// No wallet, signatures, private data, or browser TLS validation overrides.
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');
const { chromium, firefox, webkit } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

const routes = ['/', '/get-started', '/orders', '/create', '/order', '/protected',
  '/supplier', '/my-wallet', '/refunds', '/history', '/settings', '/help', '/judge'];
const base = 'https://sako-group-orders.vercel.app';

(async () => {
  const engine = process.argv[2] || 'firefox';
  const executablePath = process.env.BROWSER_EXECUTABLE;
  const browser = { chromium, firefox, webkit }[engine];
  if (!browser) throw Error('Use chromium, firefox or webkit.');
  const profile = process.env.TEST_PROFILE || fs.mkdtempSync(path.join(os.tmpdir(), 'sako-smoke-'));
  const context = await browser.launchPersistentContext(profile, {
    headless: true,
    ...(executablePath ? { executablePath } : {}),
    viewport: { width: 360, height: 900 },
  });
  const rows = [];
  const version = context.browser()?.version() ?? await context.pages()[0].evaluate(() => navigator.userAgent);
  console.log('engine', engine, 'version', version);
  try {
    await Promise.all([360, 768, 1440].map(async (width) => {
      const p = await context.newPage();
      await p.setViewportSize({ width, height: 900 });
      const errors = [], failures = [];
      p.on('pageerror', (e) => errors.push(e.message));
      p.on('requestfailed', (r) => failures.push(r.failure()?.errorText + ' ' + r.url()));
      for (const route of routes) {
        errors.length = 0; failures.length = 0;
        let status, dom;
        try {
          const response = await p.goto(base + route, { waitUntil: 'load', timeout: 25000 });
          status = response.status();
          await p.waitForTimeout(400);
          dom = await p.evaluate(() => ({
            title: document.title,
            overflow: document.documentElement.scrollWidth > innerWidth + 2,
            docWidth: document.documentElement.scrollWidth,
            viewport: innerWidth,
            headings: [...document.querySelectorAll('h1')].map(h => h.textContent.trim()),
            text: !!document.body.innerText.trim(),
            emptyLinks: [...document.querySelectorAll('a')].filter(a => !a.href).length,
          }));
        } catch (e) {
          errors.push(e.message);
        }
        const row = { engine, width, route, status, ...dom, errors: [...errors], failures: [...failures] };
        console.log(JSON.stringify(row));
        rows.push(row);
        if (width === 360 && route === '/judge') await p.screenshot({ path: engine + '-judge-360.png' });
      }
      await p.close();
    }));
  } finally {
    await context.close();
  }
  rows.sort((a,b) => a.width-b.width || routes.indexOf(a.route)-routes.indexOf(b.route));
  fs.writeFileSync(engine + '-smoke.json', JSON.stringify(rows, null, 2));
  const passed = rows.filter(r => [200,304].includes(r.status) && r.text && !r.overflow &&
    !r.errors.length && !r.failures.length);
  console.log('SUMMARY', passed.length + '/' + rows.length);
  if (passed.length !== rows.length || rows.length !== 39) process.exitCode = 1;
})().catch(e => { console.error(e); process.exit(1); });
