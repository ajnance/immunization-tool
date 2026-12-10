// Milestone 8: Settings (8), Notification settings (8a), Edit Child (3) and
// export. SPEC.md §11 scenario 12 (language).
import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { fillDate, freshStart, logIn, switcher, openVisitPrep } from './helpers';

test.beforeEach(async ({ page }) => freshStart(page));

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

async function kid(page: Page, name: string) {
  return page.evaluate(async (n) => {
    const kids = (await (await fetch('/api/children')).json()) as Array<{ id: string; name: string; dateOfBirth: string }>;
    return kids.find((k) => k.name === n)!;
  }, name);
}

// Interface words that must not appear once the app is in Spanish.
const ENGLISH = [
  'Child Status',
  'Open Questions',
  'Due now',
  'Due soon',
  'Overdue',
  'Needs info',
  'On track',
  'Coming next',
  'Not entered',
  'Add to record',
  'Add Record',
  'Visit Prep',
  'Settings',
  'Schedule',
  'Appointment',
  'Checkup',
  'Log out',
  'Reminders',
  'protects your child from',
  'Catching up',
  'Dose ',
  'Given ',
  'Save',
  'Cancel',
];

async function expectAllSpanish(page: Page, mustShow: string) {
  await expect(page.getByText(mustShow).filter({ visible: true }).first()).toBeVisible();
  const visible = await page.locator('body').innerText();
  expect(visible, 'no missing translations').not.toContain('⟦missing');
  // Whole words only ("Cancel" must not match "Cancelar").
  for (const word of ENGLISH) {
    const re = new RegExp(`(^|[^\\p{L}])${word.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}])`, 'u');
    expect(visible, `"${word}" on ${page.url()}`).not.toMatch(re);
  }
}

test('scenario 12: switch to Spanish in Settings → every screen, vaccine page and guide is in Spanish → switch back', async ({ page }) => {
  await logIn(page, 'one-child');
  const maya = await kid(page, 'Maya');
  await page.getByRole('link', { name: 'Settings', exact: true }).click();
  await page.getByRole('combobox', { name: 'Language:' }).selectOption('es');
  await expect(page.getByRole('heading', { level: 1, name: 'Ajustes' })).toBeVisible();
  await expectAllSpanish(page, 'Administrar perfiles');

  const visits: Array<[string, string]> = [
    ['/', 'Estado de los niños'],
    [`/child/${maya.id}`, 'Le tocan ahora'],
    [`/child/${maya.id}/add`, 'Buscar vacunas'],
    [`/child/${maya.id}/dose/hepb/3`, '¿Qué pasó con esta dosis?'],
    [`/child/${maya.id}/add/custom`, 'Nombre como aparece escrito'],
    [`/child/${maya.id}/add/scan`, 'Escanear un registro'],
    [`/child/${maya.id}/edit`, 'Editar el perfil de Maya'],
    [`/child/${maya.id}/record`, 'Registro personal, no es un registro oficial de vacunas.'],
    [`/visit-prep?child=${maya.id}`, 'Probablemente le tocarán en esta consulta de control'],
    ['/settings/notifications', 'Qué incluyen los recordatorios'],
    ['/vaccines', 'Todas las vacunas, de la A a la Z'],
    ['/vaccines/hepb', 'La vacuna contra la hepatitis B protege a su hijo de lo siguiente:'],
    ['/vaccines/guides/catch-up', 'Ponerse al día con las dosis que faltan'],
  ];
  for (const [path, text] of visits) {
    await page.goto(path);
    await expectAllSpanish(page, text);
  }

  // And back to English the same way.
  await page.goto('/settings');
  await page.getByRole('combobox', { name: 'Idioma:' }).selectOption('en');
  await expect(page.getByRole('heading', { level: 1, name: 'Settings' })).toBeVisible();
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1, name: 'Child Status' })).toBeVisible();
});

test('the Spanish sample family sees Spanish sample text too', async ({ page }) => {
  await logIn(page, 'spanish-family');
  await openVisitPrep(page, 'Maya');
  await expect(page.getByRole('region', { name: 'Preguntas y notas' }).filter({ visible: true })).toContainText(
    '¿Le pueden poner también la vacuna contra la influenza en la visita de los 6 meses?',
  );
});

test('Settings: one card with Add a child, Notification settings, device, FAQ, language, profiles and Log out last', async ({ page }) => {
  await logIn(page);
  await page.getByRole('link', { name: 'Settings', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Settings' })).toBeVisible();
  await expect(switcher(page)).toHaveCount(0);
  const main = page.getByRole('main');
  await expect(main.getByRole('link', { name: 'Add a child' })).toHaveAttribute('href', '/children/add?from=%2Fsettings');
  await expect(main.getByRole('link', { name: 'Notification settings' })).toHaveAttribute('href', '/settings/notifications');
  // Placeholders: buttons that go nowhere yet.
  await main.getByRole('button', { name: 'Add app to device' }).click();
  await main.getByRole('button', { name: 'Using this app / FAQ' }).click();
  await expect(page).toHaveURL(/\/settings$/);
  const profiles = page.getByRole('region', { name: 'Manage profiles' });
  await expect(profiles.getByRole('listitem')).toHaveCount(5);
  await expect(profiles.getByRole('link', { name: 'Edit Ava' })).toHaveAttribute('href', /\/child\/[^/]+\/edit$/);
  // No My Account link, no reminder log, no text/email choice.
  await expect(page.getByRole('link', { name: 'Manage your AAP My Account' })).toHaveCount(0);
  await expect(page.getByText('Reminder log (development only)')).toHaveCount(0);
  await expect(page.getByRole('checkbox', { name: 'Text messages' })).toHaveCount(0);
  // Log out sits below the profiles, at the bottom of the card.
  const logoutBox = await main.getByRole('button', { name: 'Log out' }).boundingBox();
  const profilesBox = await profiles.boundingBox();
  expect(logoutBox!.y).toBeGreaterThan(profilesBox!.y + profilesBox!.height);
});

test('Settings: Delete all app data asks first; Cancel keeps everything, Delete all data signs out and starts over', async ({ page }) => {
  await logIn(page);
  await page.getByRole('link', { name: 'Settings', exact: true }).click();
  const main = page.getByRole('main');
  // A link under Log out.
  const link = main.getByRole('button', { name: 'Delete all app data' });
  const logoutBox = await main.getByRole('button', { name: 'Log out' }).boundingBox();
  expect((await link.boundingBox())!.y).toBeGreaterThan(logoutBox!.y + logoutBox!.height);

  // It asks first, and says it can't be undone. Cancel keeps everything.
  await link.click();
  const dialog = page.getByRole('dialog', { name: 'Delete all app data?' });
  await expect(dialog).toContainText('Are you sure?');
  await expect(dialog).toContainText("You can't get it back.");
  await dialog.getByRole('button', { name: 'Cancel' }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByRole('region', { name: 'Manage profiles' }).getByRole('listitem')).toHaveCount(5);

  // Delete all data: signed out, back at the start; logging in again is a first visit with no children.
  await link.click();
  await dialog.getByRole('button', { name: 'Delete all data' }).click();
  await expect(page).toHaveURL(/\/start/);
  await logIn(page);
  await expect(page).toHaveURL(/\/onboarding\//);
  const children = await page.evaluate(() => fetch('/api/children').then((r) => r.json()));
  expect(children).toEqual([]);
});

test('Edit Child: lists doses a new birth date would make wrong before saving; checks the phone', async ({ page }) => {
  await logIn(page);
  const maya = await kid(page, 'Maya');
  await page.goto(`/child/${maya.id}/edit`);
  // No editing banner: the title names the child.
  await expect(page.getByTestId('editing-banner')).toHaveCount(0);
  await expect(page.getByRole('heading', { level: 1, name: "Edit Maya's profile" })).toBeVisible();

  // Born a month later: the birth dose of HepB is now before birth.
  const [y, m] = maya.dateOfBirth.split('-').map(Number);
  const later = new Date(Date.UTC(y, m, 1)); // next month
  await fillDate(page, 'Month and year of birth', { month: MONTHS[later.getUTCMonth()], year: String(later.getUTCFullYear()) });
  const warning = page
    .getByRole('alert')
    .filter({ hasText: "doesn't fit" })
    .or(page.getByRole('alert').filter({ hasText: "don't fit" }));
  await expect(warning).toContainText('Hepatitis B · Dose 1');
  await expect(warning).toContainText('before birth');

  // Pediatrician phone is checked.
  await page.getByRole('textbox', { name: 'Phone' }).fill('555-01');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByText('Enter a 10-digit phone number.')).toBeVisible();
  await page.getByRole('textbox', { name: 'Phone' }).fill('312 555 0100');

  // First Save confirms the warning; then it's "Save anyway".
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await page.getByRole('button', { name: 'Save anyway' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Maya' })).toBeVisible();
  await openVisitPrep(page, 'Maya');
  await expect(page.getByRole('region', { name: 'Pediatrician', exact: true }).filter({ visible: true })).toContainText('(312) 555-0100');
});

test('Notification settings: pick children and consent, no email field; no dev banner', async ({ page }) => {
  await logIn(page);
  const leo = await kid(page, 'Leo');
  await page.getByRole('link', { name: 'Settings', exact: true }).click();
  await page.getByRole('link', { name: 'Notification settings' }).click();
  await expect(page).toHaveURL(/\/settings\/notifications$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Notification settings' })).toBeVisible();
  await expect(page.getByText('Sample schedule data. Not medical guidance.')).toHaveCount(0);
  await expect(page.getByText('Reminders are sent to the email address on your HealthyChildren.org account.')).toBeVisible();
  await expect(page.getByText('For now, reminders are sent by email only.')).toHaveCount(0);

  await page.getByRole('checkbox', { name: 'Leo' }).check();
  await expect(page.getByRole('textbox')).toHaveCount(0);
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByText('Check this box so we can send you reminder emails, or clear the children above.')).toBeVisible();
  await page.getByRole('checkbox', { name: /I agree to receive reminder emails/ }).check();
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByText('Notification settings saved.')).toBeVisible();

  const prefs = await page.evaluate(async () => (await fetch('/api/reminders')).json());
  expect(prefs.perChild[leo.id]).toBe(true);
  expect(prefs.email.enabled).toBe(true);
  expect(prefs.email.consentedAt).toBeTruthy();

  await page.getByRole('link', { name: '← Settings' }).click();
  await expect(page).toHaveURL(/\/settings$/);
});

test('export: a printable personal record and a PDF download', async ({ page }) => {
  await logIn(page);
  await page.getByRole('link', { name: 'Sofía', exact: true }).click();
  await page.getByRole('main').getByRole('link', { name: 'Print', exact: true }).click();

  await expect(page.getByText('Personal record, not an official immunization record.')).toBeVisible();
  await expect(page.getByText('For an official copy, ask your pediatrician or your state immunization registry.')).toBeVisible();
  await expect(page.getByText(/^Sofía · Born [A-Z][a-z]+ \d{4}$/)).toBeVisible(); // month and year, no day
  await expect(page.getByRole('rowheader', { name: 'Hepatitis B' }).first()).toBeVisible();
  await expect(page.getByRole('region').filter({ hasText: 'Other vaccines' }).or(page.getByText('BCG')).first()).toBeVisible();

  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download PDF' }).click()]);
  expect(download.suggestedFilename()).toBe('immunization-record-Sofía.pdf');
  const bytes = readFileSync((await download.path())!);
  expect(bytes.subarray(0, 5).toString()).toBe('%PDF-');
});
