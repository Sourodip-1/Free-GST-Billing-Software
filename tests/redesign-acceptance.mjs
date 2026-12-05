/**
 * Black-box acceptance & regression suite for the SaaS redesign & bloatware removal.
 *
 * Verifies against the running app (default http://localhost:5173 backed by
 * server.js on 47371 + Neon Postgres) WITHOUT mutating B.ENTERPRISE DB records.
 *
 * Usage:
 *   APP_URL=http://localhost:5173 node tests/redesign-acceptance.mjs
 */
import { firefox, chromium } from 'playwright';
import { setTimeout as sleep } from 'timers/promises';

const APP = process.env.APP_URL || 'http://localhost:5173';
const results = [];

const check = (name, pass, detail = '') => {
  results.push({ name, pass: Boolean(pass), detail });
  console.log(`  ${pass ? '✓' : '✗'} ${name}${detail ? ` — ${detail}` : ''}`);
};

const BLOAT_TEXT_PATTERNS = [
  { label: 'FREE FOREVER', re: /free forever/i },
  { label: 'BY DICECODES', re: /by dicecodes/i },
  { label: 'MADE BY DICECODES', re: /made by dicecodes/i },
  { label: 'SUPPORT & ABOUT', re: /support & about/i },
  { label: 'SUPPORT WITH UPI', re: /support with upi/i },
  { label: 'BUY ME A COFFEE', re: /buy me a coffee/i },
  { label: 'PRINCERAMGARHIAA', re: /princeramgarhiaa/i },
];

const VIEWS = [
  { id: 'dashboard', navLabel: 'Dashboard' },
  { id: 'invoice', navLabel: 'New Invoice' },
  { id: 'clients', navLabel: 'Clients' },
  { id: 'inventory', navLabel: 'Products' },
  { id: 'purchases', navLabel: 'Purchases' },
  { id: 'expenses', navLabel: 'Expenses' },
  { id: 'cashbook', navLabel: 'Cash & bank' },
  { id: 'reports', navLabel: 'Reports' },
  { id: 'gst', navLabel: 'GST Returns' },
  { id: 'incometax', navLabel: 'Income Tax' },
  { id: 'settings', navLabel: 'Settings' },
];

async function launchBrowser() {
  const pref = process.env.PLAYWRIGHT_BROWSER;
  if (pref === 'chromium') {
    return chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true });
  }
  try {
    return await firefox.launch({ headless: true });
  } catch (err) {
    console.warn(`Firefox launch failed (${err.message.split('\n')[0]}), falling back to system Chrome.`);
    return chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true });
  }
}

async function expandAllSidebarGroups(page) {
  await page.evaluate(() => {
    document.querySelectorAll('.sidebar .nav-group-btn[aria-expanded="false"]').forEach((b) => b.click());
  });
  await sleep(150);
}

async function navigateDesktop(page, navLabel) {
  await expandAllSidebarGroups(page);
  const clicked = await page.evaluate((label) => {
    const btns = [...document.querySelectorAll('.sidebar .nav-btn')];
    const target = btns.find((b) => {
      const txt = (b.innerText || b.textContent || '').replace(/\s+/g, ' ').trim();
      return txt === label || txt.startsWith(`${label} `);
    });
    if (!target) return false;
    target.click();
    return true;
  }, navLabel);
  if (!clicked) throw new Error(`Desktop sidebar nav button not found for "${navLabel}"`);
  await sleep(900);
}

async function navigateMobile(page, navLabel) {
  const openBtn = page.locator('.mobile-topbar-btn');
  await openBtn.click();
  await page.locator('.sidebar.sidebar-open').waitFor({ state: 'visible', timeout: 5000 });
  await expandAllSidebarGroups(page);
  const clicked = await page.evaluate((label) => {
    const btns = [...document.querySelectorAll('.sidebar .nav-btn')];
    const target = btns.find((b) => {
      const txt = (b.innerText || b.textContent || '').replace(/\s+/g, ' ').trim();
      return txt === label || txt.startsWith(`${label} `);
    });
    if (!target) return false;
    target.click();
    return true;
  }, navLabel);
  if (!clicked) throw new Error(`Mobile drawer nav button not found for "${navLabel}"`);
  await sleep(900);
}

async function auditViewDomAndStyles(page, viewLabel, viewportLabel) {
  const audit = await page.evaluate(() => {
    const visible = (el) => {
      const cs = getComputedStyle(el);
      if (cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) === 0) return false;
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0;
    };

    const bodyText = document.body.innerText || '';
    const helpIcons = [
      ...document.querySelectorAll('svg.lucide-help-circle, svg.lucide-circle-help, a[title*="open the guide" i], button[title*="open the guide" i]'),
    ].filter(visible).map((el) => el.outerHTML.slice(0, 120));

    const decorativeIcons = [
      ...document.querySelectorAll('svg.lucide-sparkles, svg.lucide-star, svg.lucide-wand-2, svg.lucide-wand-sparkles'),
    ].filter(visible).map((el) => el.className?.baseVal || el.tagName);

    const modals = [...document.querySelectorAll('.modal-overlay')].filter(visible).map((m) => (m.innerText || '').slice(0, 160));

    // Anti-pill audit across controls, tabs, badges, chips, and jumpnav links.
    const pillSelectors = [
      'button',
      '[role="tab"]',
      '.status-badge',
      '.status-select',
      '.status-pill',
      '.type-badge',
      '.type-chip',
      '.currency-chip',
      '.saved-filter-chip',
      '.invoice-total-bar',
      '.settings-jumpnav a',
    ];
    const pillOffenders = [];
    for (const el of document.querySelectorAll(pillSelectors.join(', '))) {
      if (!visible(el)) continue;
      // Ignore hidden offscreen preview pane if collapsed
      if (el.closest('[style*="-99999px"]')) continue;
      const cs = getComputedStyle(el);
      const r = el.getBoundingClientRect();
      const radii = [
        cs.borderTopLeftRadius,
        cs.borderTopRightRadius,
        cs.borderBottomLeftRadius,
        cs.borderBottomRightRadius,
      ].map((v) => parseFloat(v) || 0);
      const maxR = Math.max(...radii);
      const minDim = Math.min(r.width, r.height);
      const isWidePill = r.width > r.height * 1.35 && minDim > 0 && maxR >= minDim * 0.5 && maxR >= 12;
      if (maxR >= 16 || isWidePill) {
        pillOffenders.push({
          tag: el.tagName.toLowerCase(),
          cls: String(el.className || '').slice(0, 60),
          text: (el.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 30),
          maxR,
          w: Math.round(r.width),
          h: Math.round(r.height),
        });
      }
    }

    // Anti-gradient audit on UI surfaces and buttons (excluding invoice PDF preview content).
    const gradSelectors = [
      'button',
      '.btn',
      '.nav-btn',
      '[role="tab"]',
      '.card',
      '.glass-panel',
      '.stat-card',
      '.sidebar',
      '.app-topbar',
      '.mobile-topbar',
      '.invoice-total-bar',
      '.settings-savebar',
    ];
    const gradOffenders = [];
    for (const el of document.querySelectorAll(gradSelectors.join(', '))) {
      if (!visible(el)) continue;
      if (el.closest('.invoice-preview-container')) continue;
      const bgImg = getComputedStyle(el).backgroundImage || '';
      if (/gradient\(/i.test(bgImg)) {
        gradOffenders.push({
          tag: el.tagName.toLowerCase(),
          cls: String(el.className || '').slice(0, 60),
          bgImg: bgImg.slice(0, 80),
        });
      }
    }

    const scrollWidth = document.documentElement.scrollWidth;
    const innerWidth = window.innerWidth;

    return {
      bodyText,
      helpIcons,
      decorativeIcons,
      modals,
      pillOffenders,
      gradOffenders,
      scrollWidth,
      innerWidth,
    };
  });

  for (const p of BLOAT_TEXT_PATTERNS) {
    check(`[${viewportLabel}] ${viewLabel}: no "${p.label}" text`, !p.re.test(audit.bodyText));
  }
  check(`[${viewportLabel}] ${viewLabel}: zero bloat popups (WeeklyAsk/ScreenNews/WhatsNew)`,
    audit.modals.length === 0,
    audit.modals[0] || '');
  check(`[${viewportLabel}] ${viewLabel}: zero inline ? HelpButton icons`,
    audit.helpIcons.length === 0,
    audit.helpIcons.slice(0, 3).join(' | '));
  check(`[${viewportLabel}] ${viewLabel}: zero decorative star/sparkle icons`,
    audit.decorativeIcons.length === 0,
    audit.decorativeIcons.slice(0, 3).join(', '));
  check(`[${viewportLabel}] ${viewLabel}: zero pill-shaped controls/badges/tabs`,
    audit.pillOffenders.length === 0,
    audit.pillOffenders.slice(0, 3).map((x) => JSON.stringify(x)).join(' | '));
  check(`[${viewportLabel}] ${viewLabel}: zero gradients on UI surfaces/buttons`,
    audit.gradOffenders.length === 0,
    audit.gradOffenders.slice(0, 3).map((x) => JSON.stringify(x)).join(' | '));
  check(`[${viewportLabel}] ${viewLabel}: zero horizontal page overflow (${audit.scrollWidth} <= ${audit.innerWidth})`,
    audit.scrollWidth <= audit.innerWidth,
    `scrollWidth=${audit.scrollWidth}, innerWidth=${audit.innerWidth}`);
}

function parseRgb(str) {
  const m = String(str || '').match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
  if (!m) return null;
  return [Number(m[1]), Number(m[2]), Number(m[3])];
}

function luminance(rgb) {
  if (!rgb) return -1;
  return (0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2]) / 255;
}

const browser = await launchBrowser();
let currentAuditView = 'initial';
const pageErrors = [];
const consoleErrors = [];
const cspErrors = [];
const api5xx = [];

try {
  // 1. Desktop 1280x800 context
  const desktopCtx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await desktopCtx.newPage();
  page.setDefaultTimeout(20000);

  page.on('pageerror', (err) => pageErrors.push(`desktop [${currentAuditView}]: ${err.message}`));
  page.on('console', (msg) => {
    const txt = msg.text();
    if (/Content-Security-Policy/i.test(txt)) cspErrors.push(`desktop [${currentAuditView}]: ${txt}`);
    else if (msg.type() === 'error') consoleErrors.push(`desktop [${currentAuditView}]: ${txt}`);
  });
  page.on('response', (res) => {
    if (res.url().includes('/api/') && res.status() >= 500) {
      api5xx.push(`desktop [${currentAuditView}] ${res.status()} ${res.url()}`);
    }
  });

  await page.goto(APP, { waitUntil: 'networkidle' });
  await page.locator('.sidebar .nav-btn').first().waitFor({ state: 'visible', timeout: 20000 });
  await sleep(1200);

  // Verify Neon Postgres API data loads cleanly for B.ENTERPRISE
  const neonData = await page.evaluate(async () => {
    const get = async (u) => {
      const r = await fetch(u);
      return { status: r.status, data: await r.json() };
    };
    const [profiles, clients, products, bills] = await Promise.all([
      get('/api/profiles'),
      get('/api/clients'),
      get('/api/products'),
      get('/api/bills'),
    ]);
    return { profiles, clients, products, bills };
  });

  check('Neon API /api/profiles returns 200 with B.ENTERPRISE',
    neonData.profiles.status === 200
      && Array.isArray(neonData.profiles.data)
      && neonData.profiles.data.some((p) => /B\.ENTERPRISE/i.test(p.businessName || '')),
    `status=${neonData.profiles.status}, count=${neonData.profiles.data?.length}`);
  check('Neon API /api/clients returns 200 and non-empty list',
    neonData.clients.status === 200 && Array.isArray(neonData.clients.data) && neonData.clients.data.length > 0,
    `status=${neonData.clients.status}, count=${neonData.clients.data?.length}`);
  check('Neon API /api/products returns 200 and non-empty list',
    neonData.products.status === 200 && Array.isArray(neonData.products.data) && neonData.products.data.length > 0,
    `status=${neonData.products.status}, count=${neonData.products.data?.length}`);
  check('Neon API /api/bills returns 200 and non-empty list',
    neonData.bills.status === 200 && Array.isArray(neonData.bills.data) && neonData.bills.data.length > 0,
    `status=${neonData.bills.status}, count=${neonData.bills.data?.length}`);

  // Initial load light theme verification
  const lightCheck = await page.evaluate(() => {
    const theme = document.documentElement.getAttribute('data-theme');
    const bodyBg = getComputedStyle(document.body).backgroundColor;
    const bodyColor = getComputedStyle(document.body).color;
    return { theme, bodyBg, bodyColor };
  });
  check('Initial load defaults to light theme (data-theme="light", light bg, dark ink)',
    lightCheck.theme === 'light'
      && luminance(parseRgb(lightCheck.bodyBg)) > 0.75
      && luminance(parseRgb(lightCheck.bodyColor)) < 0.3,
    JSON.stringify(lightCheck));

  // Brand single-line check on desktop sidebar
  const desktopBrand = await page.evaluate(() => {
    const el = document.querySelector('.sidebar-title');
    if (!el) return null;
    const cs = getComputedStyle(el);
    const lh = parseFloat(cs.lineHeight) || parseFloat(cs.fontSize) * 1.25;
    return {
      text: el.textContent?.trim(),
      scrollHeight: el.scrollHeight,
      lineHeight: lh,
      scrollWidth: el.scrollWidth,
      clientWidth: el.clientWidth,
    };
  });
  check('[Desktop 1280x800] .sidebar-title renders B.ENTERPRISE on a single unbroken line',
    !!desktopBrand
      && desktopBrand.text?.includes('B.ENTERPRISE')
      && desktopBrand.scrollHeight <= desktopBrand.lineHeight * 1.5
      && desktopBrand.scrollWidth <= desktopBrand.clientWidth + 1,
    JSON.stringify(desktopBrand));

  // Navigate all 11 views on desktop and run bloat/style/overflow checks
  for (const v of VIEWS) {
    currentAuditView = v.navLabel;
    if (v.id !== 'dashboard') {
      await navigateDesktop(page, v.navLabel);
    }
    await auditViewDomAndStyles(page, v.navLabel, 'Desktop 1280x800');
  }

  // QuickSearch (Ctrl+K) bloatware exclusion checks
  currentAuditView = 'QuickSearch';
  await page.keyboard.press('Control+k');
  const qsInput = page.locator('.qs-input');
  await qsInput.waitFor({ state: 'visible', timeout: 5000 });
  for (const q of ['support', 'upi', 'dicecodes']) {
    await qsInput.fill(q);
    await sleep(250);
    const listText = await page.locator('.qs-list').innerText();
    const hasBloat = /support & about|support with upi|work with dicecodes/i.test(listText);
    check(`[QuickSearch Ctrl+K] Query "${q}" yields zero bloat results (Support & About / Support with UPI / Work with DiceCodes)`,
      !hasBloat, hasBloat ? listText.slice(0, 140) : '');
  }
  await page.keyboard.press('Escape');
  await qsInput.waitFor({ state: 'detached', timeout: 5000 });

  // Clients -> Add Client (ClientModal) opens and Escape dismisses cleanly
  currentAuditView = 'Clients Modal';
  await navigateDesktop(page, 'Clients');
  await page.getByRole('button', { name: /Add Client/i }).first().click();
  const clientModal = page.locator('.modal-overlay').first();
  await clientModal.waitFor({ state: 'visible', timeout: 5000 });
  await page.keyboard.press('Escape');
  await sleep(300);
  const clientModalClosed = (await page.locator('.modal-overlay').count()) === 0;
  check('[Clients] Add Client modal opens and Escape dismisses cleanly', clientModalClosed);

  // Dark mode toggle & Tally Classic .invoice-preview-container white-paper invariant
  currentAuditView = 'Theme Toggle & Preview';
  await navigateDesktop(page, 'New Invoice');
  await page.locator('.invoice-preview-container').waitFor({ state: 'visible', timeout: 15000 });
  await sleep(600);

  const previewLight = await page.evaluate(() => {
    const inv = document.querySelector('.invoice-preview-container');
    const tally = inv?.querySelector('.grid-inv-tally-classic');
    return {
      theme: document.documentElement.getAttribute('data-theme'),
      hasTally: Boolean(tally),
      bg: inv ? getComputedStyle(inv).backgroundColor : null,
      color: inv ? getComputedStyle(inv).color : null,
    };
  });
  check('[Light mode] Invoice preview renders Tally Classic on white paper (rgb(255, 255, 255))',
    previewLight.theme === 'light'
      && previewLight.hasTally
      && previewLight.bg === 'rgb(255, 255, 255)'
      && luminance(parseRgb(previewLight.color)) < 0.3,
    JSON.stringify(previewLight));

  // Toggle dark mode ON
  const toDarkBtn = page.locator('.topbar-global button[aria-label="Dark mode"]').first();
  await toDarkBtn.click();
  await sleep(500);

  const previewDark = await page.evaluate(() => {
    const inv = document.querySelector('.invoice-preview-container');
    const tally = inv?.querySelector('.grid-inv-tally-classic');
    return {
      theme: document.documentElement.getAttribute('data-theme'),
      bodyBg: getComputedStyle(document.body).backgroundColor,
      bodyColor: getComputedStyle(document.body).color,
      hasTally: Boolean(tally),
      invBg: inv ? getComputedStyle(inv).backgroundColor : null,
      invColor: inv ? getComputedStyle(inv).color : null,
    };
  });
  check('[Dark mode] Toggle switches cleanly to data-theme="dark" (dark shell, light text)',
    previewDark.theme === 'dark'
      && luminance(parseRgb(previewDark.bodyBg)) < 0.2
      && luminance(parseRgb(previewDark.bodyColor)) > 0.7,
    JSON.stringify({ theme: previewDark.theme, bodyBg: previewDark.bodyBg, bodyColor: previewDark.bodyColor }));

  check('[Dark mode] .invoice-preview-container stays crisp white paper with Tally Classic',
    previewDark.hasTally
      && previewDark.invBg === 'rgb(255, 255, 255)'
      && luminance(parseRgb(previewDark.invColor)) < 0.3,
    JSON.stringify({ hasTally: previewDark.hasTally, invBg: previewDark.invBg, invColor: previewDark.invColor }));

  // Toggle back to light mode and wait >800ms so prefsMirror persists 'light' to /api/local-prefs
  const toLightBtn = page.locator('.topbar-global button[aria-label="Light mode"]').first();
  await toLightBtn.click();
  await sleep(1000);
  const restored = await page.evaluate(async () => {
    const domTheme = document.documentElement.getAttribute('data-theme');
    const r = await fetch('/api/local-prefs');
    const prefs = r.ok ? (await r.json())?.value : null;
    return { domTheme, serverTheme: prefs?.freegstbill_theme };
  });
  check('Dark mode toggle restores data-theme="light" and persists freegstbill_theme="light" to /api/local-prefs',
    restored.domTheme === 'light' && restored.serverTheme === 'light',
    JSON.stringify(restored));

  await desktopCtx.close();

  // 2. Mobile 375x812 context
  currentAuditView = 'mobile-initial';
  const mobileCtx = await browser.newContext({ viewport: { width: 375, height: 812 } });
  const mPage = await mobileCtx.newPage();
  mPage.setDefaultTimeout(20000);

  mPage.on('pageerror', (err) => pageErrors.push(`mobile [${currentAuditView}]: ${err.message}`));
  mPage.on('console', (msg) => {
    const txt = msg.text();
    if (/Content-Security-Policy/i.test(txt)) cspErrors.push(`mobile [${currentAuditView}]: ${txt}`);
    else if (msg.type() === 'error') consoleErrors.push(`mobile [${currentAuditView}]: ${txt}`);
  });
  mPage.on('response', (res) => {
    if (res.url().includes('/api/') && res.status() >= 500) {
      api5xx.push(`mobile [${currentAuditView}] ${res.status()} ${res.url()}`);
    }
  });

  await mPage.goto(APP, { waitUntil: 'networkidle' });
  await mPage.locator('.mobile-topbar-btn').waitFor({ state: 'visible', timeout: 20000 });
  await sleep(1000);

  // Mobile topbar business brand single-line check
  const mobileTopBrand = await mPage.evaluate(() => {
    const el = document.querySelector('.mobile-topbar-business');
    if (!el) return null;
    const cs = getComputedStyle(el);
    const lh = parseFloat(cs.lineHeight) || parseFloat(cs.fontSize) * 1.25;
    return {
      text: el.textContent?.trim(),
      scrollHeight: el.scrollHeight,
      lineHeight: lh,
      scrollWidth: el.scrollWidth,
      clientWidth: el.clientWidth,
    };
  });
  check('[Mobile 375x812] .mobile-topbar-business renders B.ENTERPRISE on a single unbroken line',
    !!mobileTopBrand
      && mobileTopBrand.text?.includes('B.ENTERPRISE')
      && mobileTopBrand.scrollHeight <= mobileTopBrand.lineHeight * 1.5
      && mobileTopBrand.scrollWidth <= mobileTopBrand.clientWidth + 1,
    JSON.stringify(mobileTopBrand));

  // Open mobile drawer, verify brand single-line inside drawer, navigate & auto-close
  await mPage.locator('.mobile-topbar-btn').click();
  await mPage.locator('.sidebar.sidebar-open').waitFor({ state: 'visible', timeout: 5000 });
  await sleep(350);

  const mobileDrawerBrand = await mPage.evaluate(() => {
    const el = document.querySelector('.sidebar.sidebar-open .sidebar-title');
    if (!el) return null;
    const cs = getComputedStyle(el);
    const lh = parseFloat(cs.lineHeight) || parseFloat(cs.fontSize) * 1.25;
    return {
      text: el.textContent?.trim(),
      scrollHeight: el.scrollHeight,
      lineHeight: lh,
      scrollWidth: el.scrollWidth,
      clientWidth: el.clientWidth,
    };
  });
  check('[Mobile 375x812] Drawer .sidebar-title renders B.ENTERPRISE on a single unbroken line',
    !!mobileDrawerBrand
      && mobileDrawerBrand.text?.includes('B.ENTERPRISE')
      && mobileDrawerBrand.scrollHeight <= mobileDrawerBrand.lineHeight * 1.5
      && mobileDrawerBrand.scrollWidth <= mobileDrawerBrand.clientWidth + 1,
    JSON.stringify(mobileDrawerBrand));

  await expandAllSidebarGroups(mPage);
  await mPage.evaluate(() => {
    const btn = [...document.querySelectorAll('.sidebar .nav-btn')].find((b) => (b.innerText || '').trim() === 'Clients');
    if (btn) btn.click();
  });
  await sleep(700);
  const drawerClosed = await mPage.evaluate(() => !document.querySelector('.sidebar.sidebar-open'));
  check('[Mobile 375x812] Mobile drawer opens via .mobile-topbar-btn, navigates, and closes automatically', drawerClosed);

  // Navigate back to Dashboard and audit all 11 views at 375x812
  for (const v of VIEWS) {
    currentAuditView = v.navLabel;
    await navigateMobile(mPage, v.navLabel);
    await auditViewDomAndStyles(mPage, v.navLabel, 'Mobile 375x812');

    if (v.id === 'invoice') {
      // On mobile, toggle preview open and verify no horizontal overflow and white paper Tally Classic
      const showPrevBtn = mPage.getByRole('button', { name: /Show Preview/i }).first();
      if (await showPrevBtn.count()) {
        await showPrevBtn.click();
        await sleep(700);
      }
      const mobilePrev = await mPage.evaluate(() => {
        const inv = document.querySelector('.invoice-preview-container');
        return {
          visible: !!inv && getComputedStyle(inv).display !== 'none',
          hasTally: !!inv?.querySelector('.grid-inv-tally-classic'),
          bg: inv ? getComputedStyle(inv).backgroundColor : null,
          scrollWidth: document.documentElement.scrollWidth,
          innerWidth: window.innerWidth,
        };
      });
      check('[Mobile 375x812] New Invoice with preview toggled open: zero page overflow & Tally Classic white paper',
        mobilePrev.visible
          && mobilePrev.hasTally
          && mobilePrev.bg === 'rgb(255, 255, 255)'
          && mobilePrev.scrollWidth <= mobilePrev.innerWidth,
        JSON.stringify(mobilePrev));
    }
  }

  await mobileCtx.close();
} finally {
  await browser.close();
}

check('Zero uncaught pageerror events across all checks', pageErrors.length === 0, pageErrors[0] || '');
check('Zero console.error messages across all checks', consoleErrors.length === 0, consoleErrors[0] || '');
check('Zero CSP violations across all checks', cspErrors.length === 0, cspErrors[0] || '');
check('Zero HTTP 5xx /api responses across all checks', api5xx.length === 0, api5xx[0] || '');

const passed = results.filter((r) => r.pass).length;
const failed = results.filter((r) => !r.pass);
console.log(`\n${passed}/${results.length} checks passed`);
if (failed.length) {
  console.log('\nFAILED CHECKS:');
  for (const f of failed) {
    console.log(`  ✗ ${f.name}${f.detail ? ` — ${f.detail}` : ''}`);
  }
  process.exit(1);
}
