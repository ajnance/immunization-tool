// Home quick actions: Record +, Appointment +, Question + (popups).
import { expect, test, type Page } from '@playwright/test';
import { fillDate, freshStart, logIn, currentChild, openVisitPrep, vpQuestions } from './helpers';

test.beforeEach(async ({ page }) => {
  await freshStart(page);
  await logIn(page);
});

const dialog = (page: Page, name: string) => page.getByRole('dialog', { name });

async function ids(page: Page) {
  return page.evaluate(async () =>
    Object.fromEntries(((await (await fetch('/api/children')).json()) as Array<{ id: string; name: string }>).map((c) => [c.name, c.id])),
  ) as Promise<Record<string, string>>;
}

function nextYear() {
  return String(new Date().getFullYear() + 1);
}

test('the three buttons sit between the notices and Child Status: on mobile Add Record has its own line', async ({ page }) => {
  const row = page.getByRole('group', { name: "Add to a child's record" });
  await expect(row.getByRole('button')).toHaveText(['Add Record', 'Appointment', 'Question']);
  const tops = await row.getByRole('button').evaluateAll((bs) => bs.map((b) => Math.round(b.getBoundingClientRect().top)));
  // 375px: Add Record alone, then Appointment and Question together.
  expect(tops[1]).toBeGreaterThan(tops[0]);
  expect(tops[1]).toBe(tops[2]);
  const order = await page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>('main [data-testid^="notice-"], main [role="group"][aria-label], main h1')]
      .filter((el) => el.checkVisibility())
      .map((el) => (el.tagName === 'H1' ? 'h1' : (el.dataset.testid ?? 'actions'))),
  );
  expect(order.slice(0, 4)).toEqual(['notice-schedule', 'notice-flu', 'actions', 'h1']);

  // Desktop: all three in one row.
  await page.setViewportSize({ width: 1024, height: 800 });
  const wide = await row.getByRole('button').evaluateAll((bs) => bs.map((b) => Math.round(b.getBoundingClientRect().top)));
  expect(new Set(wide).size).toBe(1);
});

test('Add Record: choose the child, then the record page opens for that child; the popup can be closed', async ({ page }) => {
  await page.getByRole('button', { name: 'Add Record', exact: true }).click();
  const d = dialog(page, 'Add to a record');
  await expect(d).toBeVisible();
  await expect(d.getByText('Which child is this record for?')).toBeVisible();
  await d.getByRole('button', { name: 'Close' }).click();
  await expect(d).toHaveCount(0);

  await page.getByRole('button', { name: 'Add Record', exact: true }).click();
  await dialog(page, 'Add to a record').getByRole('button', { name: 'Ava', exact: true }).click();
  const kids = await ids(page);
  await expect(page).toHaveURL(new RegExp(`/child/${kids['Ava']}/add\\?from=%2F$`));
  await expect(currentChild(page, 'Ava')).toBeVisible();
});

test('Appointment: child, type + date saved in the popup, added to that child’s appointments', async ({ page }) => {
  await page.getByRole('button', { name: 'Appointment' }).click();
  const d = dialog(page, 'Add an appointment');
  await expect(d.getByRole('button', { name: 'Cancel' })).toBeVisible();
  // All three are required.
  await d.getByRole('button', { name: 'Save' }).click();
  await expect(d.getByText('Choose at least one child.')).toBeVisible();
  await expect(d.getByText('Choose the type of appointment.')).toBeVisible();
  await expect(d.getByText('Enter the month, day and year.')).toBeVisible();

  // Children are checkboxes; the type is a radio choice.
  await expect(d.getByRole('radio')).toHaveCount(2);
  await d.getByRole('checkbox', { name: 'Leo' }).check();
  await d.getByRole('radio', { name: 'Seasonal vaccination' }).check();
  await fillDate(page, 'Appointment date', { month: 'March', day: '9', year: nextYear() });
  await d.getByRole('button', { name: 'Save' }).click();
  await expect(d).toHaveCount(0);
  await expect(page).toHaveURL(/\/$/); // no redirect
  await expect(page.getByRole('status').filter({ hasText: 'Seasonal vaccination appointment for Leo' })).toContainText(`Mar 9, ${nextYear()}`);

  // Listed on Leo's Overview, labeled with its type.
  await page.getByRole('link', { name: 'Leo', exact: true }).click();
  const list = page.getByRole('region', { name: 'Appointments' }).filter({ visible: true });
  await expect(list).toContainText(`Mar 9, ${nextYear()}`);
  await expect(list).toContainText('Seasonal vaccination');
});

test('Appointment: several children, or All children, share one appointment', async ({ page }) => {
  await page.getByRole('button', { name: 'Appointment' }).click();
  const d = dialog(page, 'Add an appointment');
  const all = d.getByRole('checkbox', { name: 'All children' });
  await all.check();
  for (const name of ['Maya', 'Leo', 'Ava', 'Sofía', 'Noah']) await expect(d.getByRole('checkbox', { name })).toBeChecked();
  // Unchecking one clears "All children"; the rest stay picked.
  await d.getByRole('checkbox', { name: 'Ava' }).uncheck();
  await expect(all).not.toBeChecked();
  await d.getByRole('checkbox', { name: 'Sofía' }).uncheck();
  await d.getByRole('checkbox', { name: 'Noah' }).uncheck();
  await d.getByRole('radio', { name: 'Checkup' }).check();
  await fillDate(page, 'Appointment date', { month: 'April', day: '2', year: nextYear() });
  await d.getByRole('button', { name: 'Save' }).click();
  await expect(d).toHaveCount(0);
  await expect(page.getByRole('status').filter({ hasText: 'Checkup appointment for Maya and Leo' })).toContainText(`Apr 2, ${nextYear()}`);

  const appts = await page.evaluate(async () =>
    Object.fromEntries(
      ((await (await fetch('/api/children')).json()) as Array<{ name: string; appointments?: Array<{ date: string; type: string }> }>).map((c) => [
        c.name,
        (c.appointments ?? []).map((a) => `${a.date} ${a.type}`),
      ]),
    ),
  );
  const added = `${nextYear()}-04-02 checkup`;
  expect(appts['Maya']).toContain(added);
  expect(appts['Maya']).toHaveLength(3); // added to her two sample appointments
  expect(appts['Leo']).toEqual([added]);
  expect(appts['Ava']).not.toContain(added);
  expect(appts['Sofía']).not.toContain(added);
});

test('Appointment: Cancel and Escape close without saving', async ({ page }) => {
  await page.getByRole('button', { name: 'Appointment' }).click();
  const d = dialog(page, 'Add an appointment');
  await d.getByRole('checkbox', { name: 'Maya' }).check();
  await d.getByRole('button', { name: 'Cancel' }).click();
  await expect(d).toHaveCount(0);
  await page.getByRole('button', { name: 'Appointment' }).click();
  await expect(d).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(d).toHaveCount(0);
  // Focus goes back to the button that opened it.
  await expect(page.getByRole('button', { name: 'Appointment' })).toBeFocused();
});

test('Question: child, optional vaccine and question, saved in the popup, listed on Home and in Visit Prep', async ({ page }) => {
  await page.getByRole('button', { name: 'Question' }).click();
  const d = dialog(page, 'Add a question');
  await d.getByRole('button', { name: 'Save' }).click();
  await expect(d.getByText('Choose a child.')).toBeVisible();
  await expect(d.getByText('Enter your question.')).toBeVisible();

  await d.getByRole('radio', { name: 'Ava' }).check();
  await d.getByLabel('Vaccine (optional)').selectOption({ label: 'Polio (IPV)' });
  await d.getByLabel('Your question').fill('Can polio and MMR be given the same day?');
  await d.getByRole('button', { name: 'Save' }).click();
  await expect(d).toHaveCount(0);
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole('status').filter({ hasText: 'Question added for Ava.' })).toBeVisible();
  // Listed on Home under Open Questions, and in Ava's Visit Prep.
  await expect(page.getByRole('region', { name: 'Open Questions' }).getByRole('region', { name: 'Ava' })).toContainText(
    'Can polio and MMR be given the same day?',
  );
  await openVisitPrep(page, 'Ava');
  await expect(vpQuestions(page)).toContainText('Can polio and MMR be given the same day?');
});

test('a save shows a temporary toast above the bottom nav that can be closed', async ({ page }) => {
  await page.getByRole('button', { name: 'Question' }).click();
  const d = dialog(page, 'Add a question');
  await d.getByRole('radio', { name: 'Maya' }).check();
  await d.getByLabel('Your question').fill('Is a fever after shots normal?');
  await d.getByRole('button', { name: 'Save' }).click();
  const toast = page.getByTestId('toast');
  await expect(toast).toContainText('Question added for Maya.');
  await expect(toast.getByRole('link', { name: "See Maya's schedule" })).toBeVisible();
  // Sits just above the tab bar.
  const [t, nav] = await Promise.all([toast.boundingBox(), page.getByRole('navigation', { name: 'Main' }).boundingBox()]);
  expect(t!.y + t!.height).toBeLessThanOrEqual(nav!.y);
  expect(nav!.y - (t!.y + t!.height)).toBeLessThan(24);
  await toast.getByRole('button', { name: 'Close' }).click();
  await expect(toast).toHaveCount(0);
});

test('the toast goes away on its own', async ({ page }) => {
  await page.clock.install();
  await page.getByRole('button', { name: 'Question' }).click();
  const d = dialog(page, 'Add a question');
  await d.getByRole('radio', { name: 'Leo' }).check();
  await d.getByLabel('Your question').fill('When is his next booster?');
  await d.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByTestId('toast')).toBeVisible();
  await page.clock.runFor(7000);
  await expect(page.getByTestId('toast')).toHaveCount(0);
});
