// Screenshots for the contact sheet. Each entry is a single page or a flow (several steps);
// it writes its PNGs and a JSON manifest to screenshots/shots/, and contact-sheet.ts lays them out in a PDF.
import fs from 'node:fs';
import path from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { fillDate, freshStart, logIn, mockReady, openVisitPrep, showSchedule } from '../../e2e/helpers';

const OUT = path.join(process.cwd(), 'screenshots', 'shots');
fs.mkdirSync(OUT, { recursive: true });

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

type Step = { label: string; file: string };

/** Collects the screenshots for one entry and writes its manifest. */
function recorder(page: Page, id: string) {
  const steps: Step[] = [];
  return {
    async shot(label: string) {
      // Hide the Next.js dev badge and let anything animating settle.
      await page.addStyleTag({
        content: 'nextjs-portal{display:none!important} *{animation:none!important;transition:none!important;caret-color:transparent!important}',
      });
      await page.waitForLoadState('networkidle');
      const file = `${id}-${String(steps.length + 1).padStart(2, '0')}.png`;
      // Grow the viewport to the whole page so fixed bars (tab bar, Save bar) sit at the bottom, as on a phone.
      // Re-measure until the height settles: some pages grow with the viewport. Start from the top.
      await page.evaluate(() => window.scrollTo(0, 0));
      let height = 812;
      for (let i = 0; i < 5; i++) {
        const h = await page.evaluate(() => Math.max(document.documentElement.scrollHeight, document.body.scrollHeight));
        if (h <= height && i > 0) break;
        height = Math.max(height, h);
        await page.setViewportSize({ width: 375, height });
        await page.waitForTimeout(150);
      }
      await page.evaluate(() => window.scrollTo(0, 0));
      await page.screenshot({ path: path.join(OUT, file) });
      await page.setViewportSize({ width: 375, height: 812 });
      steps.push({ label, file });
    },
    save(meta: { section: string; title: string; note?: string; kind: 'page' | 'flow' }) {
      fs.writeFileSync(path.join(OUT, `${id}.json`), JSON.stringify({ id, ...meta, steps }, null, 2));
    },
  };
}

async function openChild(page: Page, name: string) {
  await page.getByRole('link', { name, exact: true }).click();
  await expect(page.getByRole('heading', { level: 1, name })).toBeVisible();
}

test.beforeEach(async ({ page }) => freshStart(page));

/** Call the mock API from the page (it runs in the browser). */
async function api(page: Page, method: string, url: string, body?: unknown) {
  return page.evaluate(
    async ({ method, url, body }) => {
      const res = await fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });
      if (!res.ok) throw new Error(`${method} ${url}: ${res.status} ${await res.text()}`);
      return res.status === 204 ? null : res.json();
    },
    { method, url, body },
  );
}
async function childId(page: Page, name: string): Promise<string> {
  const kids = (await api(page, 'GET', '/api/children')) as Array<{ id: string; name: string }>;
  return kids.find((k) => k.name === name)!.id;
}
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const monthsFromNow = (n: number) => new Date(new Date().getFullYear(), new Date().getMonth() + n, 1);
/** Maya's 6-month doses, all Due now in the sample data. */
const MAYA_DUE = ['hepb', 'rotavirus', 'dtap', 'hib', 'pcv', 'ipv'] as const;

// Overview, one screenshot per kind of child. Caught up and Delayed have no sample child, so they adjust Maya's data first.
const OVERVIEWS: Array<{ id: string; child: string; title: string; note: string; setup?: (page: Page, id: string) => Promise<void> }> = [
  {
    id: '1-caught-up',
    child: 'Maya',
    title: 'Caught up',
    note: 'Maya (6 months) with her 6-month doses recorded. Only seasonal vaccines are left.',
    setup: async (page, id) => {
      for (const vaccineId of MAYA_DUE)
        await api(page, 'POST', `/api/children/${id}/doses`, {
          vaccineId,
          doseNumber: 3,
          status: 'received',
          dateGiven: iso(monthsFromNow(0)),
          source: 'manual',
        });
    },
  },
  { id: '2-due-now', child: 'Maya', title: 'Doses due now', note: 'Maya (6 months): on schedule, with her 6-month doses due now. Nothing overdue.' },
  {
    id: '3-past-due',
    child: 'Ava',
    title: 'Past due, catching up',
    note: 'Ava (20 months): Hib, PCV and DTaP boosters are overdue, with a catch-up path.',
  },
  {
    id: '4-delayed',
    child: 'Maya',
    title: 'Delayed or alternative schedule',
    note: 'Maya with “alternative schedule: yes” and DTaP 3 and PCV 3 delayed 2 months.',
    setup: async (page, id) => {
      const child = (await api(page, 'GET', `/api/children/${id}`)) as { updatedAt: string };
      await api(page, 'PATCH', `/api/children/${id}`, { alternateSchedule: 'yes', updatedAt: child.updatedAt });
      for (const vaccineId of ['dtap', 'pcv'])
        await api(page, 'POST', `/api/children/${id}/doses`, {
          vaccineId,
          doseNumber: 3,
          status: 'postponed',
          postponedUntil: iso(monthsFromNow(2)),
          source: 'manual',
        });
    },
  },
  {
    id: '5-outside-us',
    child: 'Sofía',
    title: 'Vaccines given outside the US',
    note: 'Sofía (12 years): records from Mexico, a custom vaccine (BCG) and a dose marked Not sure.',
  },
  {
    id: '6-older-catch-up',
    child: 'Noah',
    title: 'Older child catching up',
    note: 'Noah (9 years): behind on DTaP, so catch-up doses are given as Tdap or Td.',
  },
  {
    id: '7-no-history',
    child: 'Leo',
    title: 'Older child with nothing recorded',
    note: 'Leo (5 years): added by hand with no vaccine history yet.',
  },
];

for (const o of OVERVIEWS) {
  test(`page: overview, ${o.title}`, async ({ page }) => {
    const r = recorder(page, `p-overview-${o.id}`);
    await logIn(page);
    if (o.setup) await o.setup(page, await childId(page, o.child));
    await page.goto('/');
    await openChild(page, o.child);
    await r.shot(o.title);
    r.save({ section: 'Overview', title: o.title, note: o.note, kind: 'page' });
  });
}

// Schedule tab, Timeline and List, for the same children as Overview.
for (const [order, view, section] of [
  [1, 'timeline', 'Schedule: Timeline'],
  [2, 'list', 'Schedule: List'],
] as const) {
  for (const o of OVERVIEWS) {
    test(`page: schedule ${view}, ${o.title}`, async ({ page }) => {
      const r = recorder(page, `p-schedule-${order}-${view}-${o.id}`);
      await logIn(page);
      if (o.setup) await o.setup(page, await childId(page, o.child));
      await page.goto('/');
      await openChild(page, o.child);
      await showSchedule(page, view);
      await r.shot(o.title);
      r.save({ section, title: o.title, note: o.note, kind: 'page' });
    });
  }
}

// ---- Visit Prep ----

const addQuestion = (page: Page, id: string, q: { text: string; vaccineId?: string; customVaccineId?: string; answer?: string }) =>
  api(page, 'POST', `/api/children/${id}/questions`, { origin: 'manual', ...q });

const VISIT_PREPS: Array<{ id: string; child: string; title: string; note: string; setup?: (page: Page, id: string) => Promise<void> }> = [
  {
    id: '1-no-appointment',
    child: 'Leo',
    title: 'No appointment scheduled',
    note: 'Leo (5 years): no appointment, questions or pediatrician yet, so it lists what’s due now.',
  },
  {
    id: '2-custom-vaccine',
    child: 'Sofía',
    title: 'Custom vaccines',
    note: 'Sofía: BCG from Mexico is a custom vaccine, with a question about it, plus a dose marked Not sure.',
    setup: async (page, id) => {
      const record = (await api(page, 'GET', `/api/children/${id}/record`)) as { customVaccines: Array<{ id: string }> };
      await addQuestion(page, id, { text: 'Does her BCG from Mexico change anything on her schedule?', customVaccineId: record.customVaccines[0].id });
    },
  },
  {
    id: '3-questions',
    child: 'Maya',
    title: 'Questions',
    note: 'Maya: an appointment in 9 days, questions by vaccine and general (one answered), and a past question.',
    setup: async (page, id) => {
      await addQuestion(page, id, { text: 'Is it normal for her to be fussy after shots?', vaccineId: 'dtap' });
      await addQuestion(page, id, {
        text: 'How long should we wait after a cold before her shots?',
        answer: 'A mild cold is fine. Wait if she has a fever.',
      });
    },
  },
  {
    id: '4-alternate',
    child: 'Maya',
    title: 'Alternate schedule',
    note: 'Maya with “alternative schedule: yes” and DTaP 3 and PCV 3 delayed 2 months.',
    setup: OVERVIEWS.find((o) => o.id === '4-delayed')!.setup,
  },
  {
    id: '5-behind',
    child: 'Ava',
    title: 'Behind',
    note: 'Ava (20 months): overdue boosters, a question about catching up, and a past reaction.',
  },
];

for (const v of VISIT_PREPS) {
  test(`page: visit prep, ${v.title}`, async ({ page }) => {
    const r = recorder(page, `p-visitprep-${v.id}`);
    await logIn(page);
    if (v.setup) await v.setup(page, await childId(page, v.child));
    await openVisitPrep(page, v.child);
    await r.shot(v.title);
    r.save({ section: 'Visit Prep', title: v.title, note: v.note, kind: 'page' });
  });
}

// ---- Vaccines & Guides: each tab, then the page its first list item opens ----

for (const [order, tab] of [
  [1, 'Vaccines'],
  [2, 'Guides'],
] as const) {
  test(`page: vaccines & guides, ${tab}`, async ({ page }) => {
    const r = recorder(page, `p-vaccines-${order}-${tab.toLowerCase()}`);
    await logIn(page);
    await page.goto(tab === 'Guides' ? '/vaccines?tab=guides' : '/vaccines');
    await expect(page.getByRole('tab', { name: tab, selected: true })).toBeVisible();
    await r.shot(`${tab} tab`);
    r.save({
      section: 'Vaccines & Guides',
      title: `${tab} tab`,
      note: tab === 'Vaccines' ? 'All vaccines A–Z, with search.' : 'The list of guides.',
      kind: 'page',
    });

    const item = page.getByRole('tabpanel').getByRole('link').first();
    const name = (await item.locator('span').first().innerText()).split('\n')[0];
    await item.click();
    await expect(page).toHaveURL(tab === 'Guides' ? /\/vaccines\/guides\/.+/ : /\/vaccines\/[^/?]+$/);
    await expect(page.getByRole('heading', { level: 1 }).filter({ visible: true }).first()).toBeVisible();
    const d = recorder(page, `p-vaccines-${order}b-${tab.toLowerCase()}-detail`);
    await d.shot(name);
    d.save({
      section: 'Vaccines & Guides',
      title: `Tap a ${tab === 'Guides' ? 'guide' : 'vaccine'}: ${name}`,
      note: `Opened from the first item on the ${tab} tab.`,
      kind: 'page',
    });
  });
}

// ---- Settings: the main page, then the pages it links to ----

test('page: settings', async ({ page }) => {
  await logIn(page);
  await page.goto('/settings');
  const main = recorder(page, 'p-settings-1-main');
  await expect(page.getByRole('heading', { level: 1, name: 'Settings' })).toBeVisible();
  await main.shot('Settings');
  main.save({ section: 'Settings', title: 'Settings', note: 'Opened from the gear icon in the header.', kind: 'page' });

  const linked: Array<[string, string, () => ReturnType<Page['getByRole']>]> = [
    ['2-add-child', 'Add a child', () => page.getByRole('link', { name: 'Add a child' })],
    ['3-notifications', 'Notification settings', () => page.getByRole('link', { name: 'Notification settings' })],
    ['4-child-profile', 'Child profile (Maya)', () => page.getByRole('link', { name: 'Edit Maya' })],
  ];
  for (const [id, title, link] of linked) {
    await page.goto('/settings');
    await link().filter({ visible: true }).click();
    await expect(page).not.toHaveURL(/\/settings$/);
    await expect(page.getByRole('heading', { level: 1 }).filter({ visible: true }).first()).toBeVisible();
    const r = recorder(page, `p-settings-${id}`);
    await r.shot(title);
    r.save({ section: 'Settings', title, note: `Tap “${title === 'Child profile (Maya)' ? 'Maya' : title}” on Settings.`, kind: 'page' });
  }
});

// ---- Home ----

type Q = { id: string; text: string; resolved: boolean; updatedAt: string };
const questionsOf = (page: Page, id: string) => api(page, 'GET', `/api/children/${id}/questions`) as Promise<Q[]>;
/** Keep only these children on the account. */
async function keepOnly(page: Page, names: string[]) {
  const kids = (await api(page, 'GET', '/api/children')) as Array<{ id: string; name: string }>;
  for (const k of kids) if (!names.includes(k.name)) await api(page, 'DELETE', `/api/children/${k.id}`);
}
async function recordReceived(page: Page, name: string, doses: Array<[string, number]>) {
  const id = await childId(page, name);
  for (const [vaccineId, doseNumber] of doses)
    await api(page, 'POST', `/api/children/${id}/doses`, { vaccineId, doseNumber, status: 'received', dateGiven: iso(monthsFromNow(0)), source: 'manual' });
}
const catchUpMaya = (page: Page) =>
  recordReceived(
    page,
    'Maya',
    MAYA_DUE.map((v) => [v, 3]),
  );
const catchUpAva = (page: Page) =>
  recordReceived(page, 'Ava', [
    ['dtap', 4],
    ['hib', 4],
    ['pcv', 4],
    ['hepa', 2],
  ]);
async function resolveAllQuestions(page: Page) {
  const kids = (await api(page, 'GET', '/api/children')) as Array<{ id: string }>;
  for (const k of kids)
    for (const q of await questionsOf(page, k.id))
      if (!q.resolved) await api(page, 'PATCH', `/api/children/${k.id}/questions/${q.id}`, { resolved: true, updatedAt: q.updatedAt });
}

// Home, one screenshot per mix of children. Only the first keeps the notices (schedule update, flu season); the rest close them.
const HOMES: Array<{ id: string; title: string; note: string; notices?: boolean; setup?: (page: Page) => Promise<void> }> = [
  {
    id: '1-notices',
    title: 'With notices',
    note: 'All 5 sample children, with the schedule-update and flu-season notices above the action buttons.',
    notices: true,
  },
  {
    id: '2-caught-up',
    title: 'All caught up',
    note: 'Maya and Ava with every due dose recorded, and no open questions.',
    setup: async (page) => {
      await keepOnly(page, ['Maya', 'Ava']);
      await catchUpMaya(page);
      await catchUpAva(page);
      await resolveAllQuestions(page);
    },
  },
  {
    id: '3-due-now',
    title: 'Doses due now',
    note: 'Maya (6-month doses) and Leo (4–6 year doses) have doses due now. Nothing overdue.',
    setup: async (page) => {
      await keepOnly(page, ['Maya', 'Leo']);
      await resolveAllQuestions(page);
    },
  },
  {
    id: '4-mix',
    title: 'A mix, one child past due',
    note: 'Maya caught up, Leo with doses due now, and Ava past due.',
    setup: async (page) => {
      await keepOnly(page, ['Maya', 'Leo', 'Ava']);
      await catchUpMaya(page);
    },
  },
  {
    id: '5-questions',
    title: 'Open questions',
    note: 'All 5 children, with open questions for 4 of them. Ava’s has an answer noted.',
    setup: async (page) => {
      const id = await childId(page, 'Ava');
      const [q] = await questionsOf(page, id);
      await api(page, 'PATCH', `/api/children/${id}/questions/${q.id}`, {
        answer: 'Catch up DTaP, Hib and PCV at the next visit.',
        updatedAt: q.updatedAt,
      });
    },
  },
];

for (const h of HOMES) {
  test(`page: home, ${h.title}`, async ({ page }) => {
    const r = recorder(page, `p-home-${h.id}`);
    await logIn(page);
    if (h.setup) await h.setup(page);
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1 }).filter({ visible: true }).first()).toBeVisible();
    if (!h.notices) {
      await page.waitForLoadState('networkidle');
      for (const id of ['schedule', 'flu']) {
        const notice = page.getByTestId(`notice-${id}`).filter({ visible: true });
        if ((await notice.count()) === 0) continue;
        await notice.getByRole('button', { name: 'Close notice' }).click();
        await expect(notice).toHaveCount(0);
      }
    }
    await r.shot(h.title);
    r.save({ section: 'Home', title: h.title, note: h.note, kind: 'page' });
  });
}

test('flow: adding a record (Maya, Hepatitis B dose 3)', async ({ page }) => {
  const r = recorder(page, 'f-1-add-record');
  await logIn(page);
  await openChild(page, 'Maya');
  await r.shot('1. Overview: tap “Record this dose” under Hepatitis B');

  const hepb = page.getByRole('region', { name: 'Due now' }).getByRole('listitem').filter({ hasText: 'Hepatitis B' });
  await hepb.getByRole('link', { name: 'Record this dose' }).click();
  await expect(page).toHaveURL(/\/dose\/hepb\/3$/);
  await r.shot('2. Dose Edit opens with Received selected');

  const now = new Date();
  await fillDate(page, 'Date given', { month: MONTHS[now.getMonth()], year: String(now.getFullYear()) });
  await r.shot('3. Enter the month and year given');

  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page).toHaveURL(/\/child\/[^/]+$/);
  await expect(page.getByRole('region', { name: 'Due now' })).not.toContainText('Hepatitis B');
  await r.shot('4. Back on Overview: Hepatitis B is no longer due');
  r.save({ section: 'Flows', title: 'Adding a record', note: 'Recording a dose from Overview’s Due now list.', kind: 'flow' });
});

test('flow: adding a custom vaccine from the child’s record (Leo, BCG)', async ({ page }) => {
  const r = recorder(page, 'f-2-add-custom-vaccine');
  await logIn(page);
  await openChild(page, 'Leo');
  await r.shot('1. Leo’s page: tap “Add Record”');

  await page.getByRole('link', { name: 'Add Record' }).click();
  await expect(page.getByRole('searchbox', { name: 'Search vaccines' })).toBeVisible();
  await r.shot('2. Add to record: search the vaccine list');

  await page.getByRole('searchbox', { name: 'Search vaccines' }).fill('BCG');
  await expect(page.getByText('No vaccines match “BCG”.', { exact: false })).toBeVisible();
  await r.shot('3. “BCG” isn’t on the AAP schedule: tap “Add a Custom Vaccine”');

  await page.getByRole('link', { name: 'Add a Custom Vaccine' }).filter({ visible: true }).click();
  await expect(page.getByRole('textbox', { name: 'Name as written' })).toHaveValue('BCG');
  await r.shot('4. Custom vaccine: the name carries over from the search');

  await page.getByRole('textbox', { name: 'Country (optional)' }).fill('Mexico');
  await fillDate(page, 'Date given', { month: 'March', year: '2023' });
  await page.getByRole('textbox', { name: 'Dose notes (optional)' }).fill('Scar on left arm.');
  await r.shot('5. Add the country, month and year given, and notes');

  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('region', { name: 'Other vaccines' })).toContainText('BCG');
  await r.shot('6. Back on Leo’s Overview: BCG is under Other vaccines');
  r.save({
    section: 'Flows',
    title: 'Adding a custom vaccine',
    note: 'From the child’s record, for a vaccine that isn’t on the AAP schedule (here, BCG given in Mexico). It doesn’t change any AAP statuses.',
    kind: 'flow',
  });
});

test('flow: using a custom vaccine in a dose record (Sofía, MMR 2 as SRP from Mexico)', async ({ page }) => {
  const r = recorder(page, 'f-3-custom-in-record');
  await logIn(page);
  await openChild(page, 'Sofía');
  await r.shot('1. Sofía’s Overview: MMR Dose 2 needs info. Tap “Update this dose”');

  await page
    .getByRole('region', { name: 'Needs info' })
    .getByRole('link', { name: /Update this dose/ })
    .click();
  await expect(page).toHaveURL(/\/dose\/mmr\/2/);
  await page.getByRole('radio', { name: /Received as a custom vaccine/ }).check();
  await r.shot('2. Dose Edit: pick “Received as a custom vaccine”, then tap “Add a custom vaccine”');

  await page.getByRole('link', { name: 'Add a custom vaccine' }).click();
  await expect(page).toHaveURL(/\/add\/custom\?return=/);
  await page.getByRole('textbox', { name: 'Name as written' }).fill('SRP');
  await page.getByRole('textbox', { name: 'Country (optional)' }).fill('Mexico');
  await fillDate(page, 'Date given', { month: 'March', year: '2020' });
  await page.getByRole('textbox', { name: 'Dose notes (optional)' }).fill('Sarampión, rubéola y parotiditis (MMR).');
  await r.shot('3. Add it as written on her record from Mexico (SRP is MMR in Spanish)');

  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page).toHaveURL(/\/dose\/mmr\/2\?(.*&)?custom=/);
  await expect(page.getByRole('combobox', { name: 'Which custom vaccine?' }).locator('option:checked')).toHaveText('SRP · March 2020 · Mexico');
  await r.shot('4. Back on Dose Edit: SRP is picked and the date filled in from it');

  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page).not.toHaveURL(/\/dose\//);
  await expect(page.getByRole('region', { name: 'Needs info' })).toHaveCount(0);
  await r.shot('5. Back on Overview: MMR Dose 2 counts as given, and nothing needs info');
  r.save({
    section: 'Flows',
    title: 'Using a custom vaccine in a dose record',
    note: 'Sofía’s MMR Dose 2 was marked Not sure. Her record from Mexico lists it as SRP, so it’s added as a custom vaccine and recorded as that dose.',
    kind: 'flow',
  });
});

test('flow: onboarding a new family', async ({ page }) => {
  const r = recorder(page, 'f-4-onboarding');
  // The new-family sample account: not set up yet; My Account has Maya, Ava and Sofía to import.
  await mockReady(page);
  await api(page, 'PUT', '/api/__dev/sample-account', { accountKey: 'new-family' });
  await page.getByRole('textbox', { name: 'Email' }).fill('parent@example.com');
  await r.shot('1. Log in');

  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page).toHaveURL(/\/onboarding\/agreement$/);
  await page.getByLabel('I have read and agree to the terms of use and privacy policy.').filter({ visible: true }).check();
  await r.shot('2. Agree to the terms of use and privacy policy');

  await page.getByRole('button', { name: 'Agree and continue' }).click();
  await expect(page).toHaveURL(/\/onboarding\/children$/);
  await expect(page.getByText('No children selected').filter({ visible: true })).toBeVisible();
  await r.shot('3. Add children: the children on the AAP account are listed, none checked');

  await page.getByLabel(/Maya/).filter({ visible: true }).check();
  await page.getByRole('button', { name: '+ Add a child' }).click();
  await page.getByRole('textbox', { name: "Child's first name" }).fill('Leo');
  await fillDate(page, 'Month and year of birth', { month: 'October', year: '2021' });
  await expect(page.getByText('2 children selected').filter({ visible: true })).toBeVisible();
  await r.shot('4. Check Maya, and add Leo by hand');

  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.getByText('Child 1 of 2').filter({ visible: true })).toBeVisible();
  await r.shot('5. Child 1 of 2: Maya’s details, filled in from the AAP account');

  await page.getByRole('button', { name: 'Next child' }).click();
  await expect(page.getByText('Child 2 of 2').filter({ visible: true })).toBeVisible();
  await r.shot('6. Child 2 of 2: Leo’s details');

  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page).toHaveURL(/\/onboarding\/reminders$/);
  await r.shot('7. Reminders (optional)');

  await page.getByRole('button', { name: 'Finish' }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByTestId('child-card')).toHaveCount(2);
  await r.shot('8. Home with both children');
  r.save({
    section: 'Flows',
    title: 'Onboarding a new family',
    note: 'First visit: log in, agree, pick children from the AAP account or add them by hand, check each child’s details, set reminders, and land on Home.',
    kind: 'flow',
  });
});

/**
 * Save the current page as one standalone HTML file: the rendered markup, every stylesheet inlined, and
 * images and fonts embedded as data URLs. Scripts are dropped, so it's a static snapshot (links don't work).
 */
async function saveHtml(page: Page, file: string) {
  const html = await page.evaluate(async () => {
    const toDataUrl = async (url: string) => {
      const res = await fetch(url);
      const blob = await res.blob();
      return new Promise<string>((resolve) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result as string);
        reader.readAsDataURL(blob);
      });
    };
    const embedUrls = async (css: string, base: string) => {
      const urls = [...new Set([...css.matchAll(/url\(["']?([^"')]+)["']?\)/g)].map((m) => m[1]).filter((u) => !u.startsWith('data:')))];
      for (const u of urls) css = css.split(u).join(await toDataUrl(new URL(u, base).href));
      return css;
    };
    let css = '';
    // Use each stylesheet's original text: rebuilding it from cssRules loses shorthands that use var().
    for (const sheet of Array.from(document.styleSheets)) {
      const text = sheet.href ? await (await fetch(sheet.href)).text() : (sheet.ownerNode?.textContent ?? '');
      css += (await embedUrls(text, sheet.href ?? location.href)) + '\n';
    }
    const doc = document.documentElement.cloneNode(true) as HTMLElement;
    doc.querySelectorAll('script, link[rel="stylesheet"], link[rel="preload"], style, nextjs-portal, noscript').forEach((el) => el.remove());
    for (const img of Array.from(doc.querySelectorAll('img'))) {
      const src = (img as HTMLImageElement).currentSrc || img.getAttribute('src');
      if (src && !src.startsWith('data:')) img.setAttribute('src', await toDataUrl(new URL(src, location.href).href));
      img.removeAttribute('srcset');
    }
    const style = document.createElement('style');
    style.textContent = css;
    doc.querySelector('head')!.appendChild(style);
    return '<!doctype html>\n' + doc.outerHTML;
  });
  fs.writeFileSync(path.join(process.cwd(), 'screenshots', file), html);
  fs.writeFileSync(path.join(process.cwd(), 'screenshots', file.replace(/\.html$/, '-figma.html')), forFigma(html));
}

/**
 * A copy for Figma's HTML import, which renders at desktop width: drop the desktop (min-width) media blocks so the
 * phone layout holds at any width, fix the page at 375px, and put the fixed tab bar at the end of the page.
 */
function forFigma(html: string) {
  let out = '';
  let i = 0;
  const start = /@media\s*\(min-width:\s*768px\)\s*\{/g;
  for (let m = start.exec(html); m; m = start.exec(html)) {
    out += html.slice(i, m.index);
    let depth = 0;
    let j = m.index + m[0].length - 1;
    for (; j < html.length; j++) {
      if (html[j] === '{') depth++;
      else if (html[j] === '}' && --depth === 0) break;
    }
    i = j + 1;
    start.lastIndex = i;
  }
  out += html.slice(i);
  // Loose " · Dose N" text after a vaccine link: keep it in one piece (the importer misplaces text split across lines).
  out = out.replace(/<\/a> · ([^<]+)</g, '</a> <span style="white-space:nowrap">· $1</span><');
  return out.replace('</head>', '<style>html,body{width:375px;margin:0} nav[aria-label="Main"],[class*="__actions"]{position:static!important}</style></head>');
}

test('html: home with notices', async ({ page }) => {
  await logIn(page);
  await page.goto('/');
  await expect(page.getByTestId('notice-schedule').filter({ visible: true })).toBeVisible();
  await page.waitForLoadState('networkidle');
  await saveHtml(page, 'home-with-notices.html');
});

for (const id of ['4-delayed', '7-no-history']) {
  const o = OVERVIEWS.find((x) => x.id === id)!;
  test(`html: overview, ${o.title}`, async ({ page }) => {
    await logIn(page);
    if (o.setup) await o.setup(page, await childId(page, o.child));
    await page.goto('/');
    await openChild(page, o.child);
    await page.waitForLoadState('networkidle');
    await saveHtml(page, `overview-${id.replace(/^\d-/, '')}.html`);
  });
}

for (const view of ['timeline', 'list'] as const) {
  for (const id of ['2-due-now', '3-past-due']) {
    const o = OVERVIEWS.find((x) => x.id === id)!;
    test(`html: schedule ${view}, ${o.title}`, async ({ page }) => {
      await logIn(page);
      await page.goto('/');
      await openChild(page, o.child);
      await showSchedule(page, view);
      await page.waitForLoadState('networkidle');
      await saveHtml(page, `${view}-${id.replace(/^\d-/, '')}.html`);
    });
  }
}

for (const id of ['2-custom-vaccine', '5-behind']) {
  const v = VISIT_PREPS.find((x) => x.id === id)!;
  test(`html: visit prep, ${v.title}`, async ({ page }) => {
    await logIn(page);
    if (v.setup) await v.setup(page, await childId(page, v.child));
    await openVisitPrep(page, v.child);
    await page.waitForLoadState('networkidle');
    await saveHtml(page, `visit-prep-${id.replace(/^\d-/, '')}.html`);
  });
}

for (const tab of ['Vaccines', 'Guides'] as const) {
  test(`html: vaccines & guides, ${tab}`, async ({ page }) => {
    await logIn(page);
    await page.goto(tab === 'Guides' ? '/vaccines?tab=guides' : '/vaccines');
    await expect(page.getByRole('tab', { name: tab, selected: true })).toBeVisible();
    await page.waitForLoadState('networkidle');
    await saveHtml(page, `${tab.toLowerCase()}-tab.html`);
    await page.getByRole('tabpanel').getByRole('link').first().click();
    await expect(page).toHaveURL(tab === 'Guides' ? /\/vaccines\/guides\/.+/ : /\/vaccines\/[^/?]+$/);
    await expect(page.getByRole('heading', { level: 1 }).filter({ visible: true }).first()).toBeVisible();
    await page.waitForLoadState('networkidle');
    await saveHtml(page, `${tab === 'Guides' ? 'guide' : 'vaccine'}-detail.html`);
  });
}

test('html: record a dose (Dose Edit, Maya HepB 3)', async ({ page }) => {
  await logIn(page);
  await openChild(page, 'Maya');
  const hepb = page.getByRole('region', { name: 'Due now' }).getByRole('listitem').filter({ hasText: 'Hepatitis B' });
  await hepb.getByRole('link', { name: 'Record this dose' }).click();
  await expect(page).toHaveURL(/\/dose\/hepb\/3$/);
  await page.waitForLoadState('networkidle');
  await saveHtml(page, 'record-a-dose.html');
});
