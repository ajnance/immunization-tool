// Milestone 5: recording — Add to Record (4a), Dose Edit (4), Custom Vaccine (4d).
// SPEC.md §11 scenario 3 (mark Received → status updates), 6 (Not sure) and 9 (custom vaccine).
import { expect, test, type Page } from '@playwright/test';
import { fillDate, freshStart, logIn, switcher, currentChild, pickChild, openVisitPrep, vpQuestions, showSchedule, showOverview } from './helpers';

test.beforeEach(async ({ page }) => freshStart(page));

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
/** Delayed dates are month and year only ("December 2026"). */
const monthYear = (d: Date) => d.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
const monthOnly = (d: Date) => ({ month: MONTHS[d.getMonth()], year: String(d.getFullYear()) });
/** On the schedule, a delayed dose has two chips: "Delayed", then "Due now" (its month has started) or "From <month>". */
const delayedChips = (d: Date) => {
  const first = new Date(d.getFullYear(), d.getMonth(), 1);
  return first <= new Date() ? 'Delayed Due now' : `Delayed From ${monthYear(d)}`;
};
const inDays = (n: number) => {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return d;
};
/** The 1st of the month n months from now: always a later calendar month than today, whatever today is. */
const monthsAhead = (n: number) => {
  const d = new Date();
  return new Date(d.getFullYear(), d.getMonth() + n, 1);
};

async function openChild(page: Page, name: string) {
  await page.getByRole('link', { name, exact: true }).click();
  await expect(page.getByRole('heading', { level: 1, name })).toBeVisible();
}
const summaryCount = (page: Page, label: string) => page.getByRole('region', { name: 'Vaccine summary' }).getByText(label, { exact: true }).locator('..');

test('scenario 3 (Maya): mark a dose Received with a valid date → status updates', async ({ page }) => {
  await logIn(page);
  await openChild(page, 'Maya');
  await expect(summaryCount(page, 'Due now')).toContainText('6');

  const hepb = page.getByRole('region', { name: 'Due now' }).getByRole('listitem').filter({ hasText: 'Hepatitis B' });
  await hepb.getByRole('link', { name: 'Record this dose' }).click();
  await expect(page).toHaveURL(/\/dose\/hepb\/3$/);

  // A chip above the vaccine name names the child (no editing banner); the selector and tab bar are gone.
  await expect(page.getByTestId('child-chip').filter({ visible: true })).toHaveText('Maya');
  await expect(page.getByTestId('editing-banner')).toHaveCount(0);
  await expect(switcher(page)).toHaveCount(0);
  await expect(page.getByRole('navigation', { name: 'Main' })).toHaveCount(0);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Hepatitis B · Dose 3');
  await expect(page.getByRole('radio', { name: 'Received', exact: true })).toBeChecked();
  await expect(page.getByText('If your child got one shot that covered several vaccines, log each one.')).toBeVisible();

  // Month and year only.
  await expect(page.getByRole('group', { name: 'Date given' }).getByLabel(/^Day/)).toHaveCount(0);
  await fillDate(page, 'Date given', monthOnly(new Date()));
  await page.getByRole('button', { name: 'Save' }).click();

  await expect(page).toHaveURL(/\/child\/[^/]+$/); // opened from Overview, so back to Overview
  await expect(summaryCount(page, 'Due now')).toContainText('5');
  await expect(page.getByRole('region', { name: 'Due now' })).not.toContainText('Hepatitis B');
  await showSchedule(page);
  await expect(page.getByRole('link', { name: `Hepatitis B Dose 3 Given ${monthYear(new Date())}` })).toBeVisible();
});

test('Dose Edit blocks impossible dates and needs a date', async ({ page }) => {
  await logIn(page);
  await openChild(page, 'Maya');
  await showSchedule(page);
  await page.getByRole('link', { name: /Rotavirus Dose 3 Due now/ }).click();

  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('Enter the month and year.')).toBeVisible();
  await expect(page.getByRole('group', { name: 'Date given' }).getByLabel('Month')).toBeFocused();

  const nextMonth = new Date();
  nextMonth.setDate(1);
  nextMonth.setMonth(nextMonth.getMonth() + 1);
  await fillDate(page, 'Date given', monthOnly(nextMonth));
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('This date is in the future.')).toBeVisible();
  await expect(page).toHaveURL(/\/dose\/rotavirus\/3(\?back=schedule(&view=list)?)?$/);

  await fillDate(page, 'Date given', { month: 'January', year: '2020' });
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('This date is before your child was born.')).toBeVisible();

  await page.getByRole('link', { name: 'Cancel' }).click();
  await expect(page.getByRole('link', { name: /Rotavirus Dose 3 Due now/ })).toBeVisible();
});

test('scenario 6: Not sure → where to look → a question is added → the child shows Needs info', async ({ page }) => {
  await logIn(page);
  await openChild(page, 'Leo');
  await showSchedule(page);
  await page.getByRole('link', { name: /Diphtheria.*Dose 5 Due now/ }).click();

  // Plain Received has just the date and reaction notes, no custom vaccine picker.
  await expect(page.getByRole('radio', { name: 'Received', exact: true })).toBeChecked();
  await expect(page.getByRole('combobox', { name: 'Which custom vaccine?' })).toHaveCount(0);
  await expect(page.getByRole('textbox', { name: 'Reaction notes (optional)' })).toBeVisible();
  // Received as a custom vaccine: Leo has none entered, so the picker is disabled and saving says why.
  await page.getByRole('radio', { name: /Received as a custom vaccine/ }).check();
  const custom = page.getByRole('combobox', { name: 'Which custom vaccine?' });
  await expect(custom).toBeDisabled();
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('Leo has no custom vaccines yet. Add one with the link above.')).toBeVisible();

  // "Add a custom vaccine" at the end of the picker's description; saving it comes back here with it picked.
  await page.getByRole('link', { name: 'Add a custom vaccine' }).click();
  await expect(page).toHaveURL(/\/add\/custom\?return=/);
  await page.getByRole('textbox', { name: 'Name as written' }).fill('DPT');
  await page.getByRole('textbox', { name: 'Country (optional)' }).fill('Brazil');
  await fillDate(page, 'Date given', { month: 'March', year: '2024' });
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page).toHaveURL(/\/dose\/dtap\/5\?(.*&)?custom=/);
  await expect(page.getByRole('radio', { name: /Received as a custom vaccine/ })).toBeChecked();
  await expect(page.getByRole('combobox', { name: 'Which custom vaccine?' }).locator('option:checked')).toHaveText('DPT · March 2024 · Brazil');
  await expect(page.getByRole('group', { name: 'Date given' }).getByLabel('Year')).toHaveValue('2024');
  // Opening it again starts empty (the page stays mounted in the background; it must not keep the last entry).
  await page.getByRole('link', { name: 'Add a custom vaccine' }).click();
  await expect(page).toHaveURL(/\/add\/custom\?return=/);
  await expect(page.getByRole('textbox', { name: 'Name as written' }).filter({ visible: true })).toHaveValue('');
  await expect(page.getByRole('textbox', { name: 'Country (optional)' }).filter({ visible: true })).toHaveValue('');
  await page.getByRole('link', { name: 'Cancel' }).filter({ visible: true }).click();
  await expect(page).toHaveURL(/\/dose\/dtap\/5/);

  await page.getByRole('radio', { name: 'Not sure' }).check();
  await expect(page.getByText('Where to look:')).toBeVisible();
  await expect(page.getByText('Your state immunization registry')).toBeVisible();
  // No Scan a record button under Not sure.
  await expect(page.getByRole('main').getByRole('link', { name: 'Scan a record' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Save' }).click();

  await expect(page.getByRole('link', { name: /Diphtheria.*Dose 5 Needs info/ })).toBeVisible();
  await expect(currentChild(page, 'Leo')).toBeVisible();
  await openVisitPrep(page, 'Leo');
  await expect(vpQuestions(page)).toContainText("Was Diphtheria, tetanus and whooping cough (DTaP) dose 5 given? Check Leo's records.");
  // The question is saved for Visit Prep (screen 5, milestone 7).
  const qs = await page.evaluate(async () => {
    const kids = (await (await fetch('/api/children')).json()) as Array<{ id: string; name: string }>;
    const leo = kids.find((k) => k.name === 'Leo')!;
    return (await (await fetch(`/api/children/${leo.id}/questions`)).json()) as Array<{ origin: string; vaccineId?: string }>;
  });
  expect(qs).toContainEqual(expect.objectContaining({ origin: 'notSure', vaccineId: 'dtap' }));
});

test('scenario 9: search "BCG" → no match → add a custom vaccine by month name → saved under Other vaccines', async ({ page }) => {
  await logIn(page);
  await openChild(page, 'Leo');
  await page.getByRole('link', { name: 'Add Record' }).click();
  // Add to record shows the switcher with the child (no editing banner) and its own action bar instead of the tab bar.
  await expect(currentChild(page, 'Leo')).toBeVisible();
  await expect(page.getByTestId('editing-banner')).toHaveCount(0);
  await expect(page.getByRole('navigation', { name: 'Main' })).toHaveCount(0);

  await page.getByRole('searchbox', { name: 'Search vaccines' }).fill('BCG');
  await expect(page.getByText('No vaccines match “BCG”.', { exact: false })).toBeVisible();
  await page.getByRole('link', { name: 'Add a Custom Vaccine' }).filter({ visible: true }).click();

  await expect(page).toHaveURL(/\/add\/custom\?name=BCG$/);
  await expect(page.getByRole('textbox', { name: 'Name as written' })).toHaveValue('BCG');
  await page.getByRole('textbox', { name: 'Country (optional)' }).fill('Mexico');
  // Month is picked by name; month and year only (no day).
  await expect(page.getByRole('group', { name: 'Date given' }).getByLabel(/^Day/)).toHaveCount(0);
  await fillDate(page, 'Date given', { month: 'March', year: '2023' });
  await page.getByRole('textbox', { name: 'Dose notes (optional)' }).fill('Scar on left arm.');
  // No pediatrician confirmation: no "Ask my pediatrician" or "confirmed" checkbox.
  await expect(page.getByRole('checkbox')).toHaveCount(0);
  await page.getByRole('button', { name: 'Save' }).click();

  const other = page.getByRole('region', { name: 'Other vaccines' });
  await expect(other).toContainText('BCG');
  await expect(other).toContainText('March 2023 · Mexico');
  await expect(other).not.toContainText('confirmed');
  // Custom vaccines never change AAP statuses.
  await expect(summaryCount(page, 'Overdue')).toContainText('0');

  // Editing it has no confirmation checkbox either.
  await other.getByRole('link', { name: /BCG/ }).click();
  await expect(page.getByRole('textbox', { name: 'Name as written' })).toHaveValue('BCG');
  await expect(page.getByRole('checkbox')).toHaveCount(0);

  // No automatic "confirm how it fits" question in Visit Prep.
  await openVisitPrep(page, 'Leo');
  await expect(page.getByRole('heading', { level: 1 }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText(/Confirm how BCG/)).toHaveCount(0);
});

test('Add to Record: typo-tolerant search, then pick a dose (default: next unrecorded)', async ({ page }) => {
  await logIn(page);
  await openChild(page, 'Maya');
  await page.getByRole('link', { name: 'Add Record' }).click();

  // Quick picks while the search is empty.
  await expect(page.getByRole('region', { name: 'Due Next for Maya' })).toContainText('Hepatitis B');
  await expect(page.getByRole('region', { name: 'Recently logged' })).toHaveCount(0);

  await page.getByRole('searchbox', { name: 'Search vaccines' }).fill('polo');
  await expect(page.getByRole('button', { name: /Polio \(IPV\)/ })).toBeVisible();
  await page.getByRole('searchbox', { name: 'Search vaccines' }).fill('poilo');
  await page.getByRole('button', { name: /Polio \(IPV\)/ }).click();
  await expect(page.getByRole('radio', { name: /Dose 3/ })).toBeChecked();
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page).toHaveURL(/\/dose\/ipv\/3$/);
});

test('Add to Record: a vaccine with only one dose to offer (COVID-19) skips the dose step', async ({ page }) => {
  await logIn(page);
  await openChild(page, 'Maya');
  await page.getByRole('link', { name: 'Add Record' }).click();
  await page.getByRole('searchbox', { name: 'Search vaccines' }).fill('covid');
  await page.getByRole('button', { name: /^COVID-19/ }).click();
  await expect(page).toHaveURL(/\/dose\/covid19\/1$/);
  await expect(page.getByRole('radio', { name: /Dose 1/ })).toHaveCount(0);

  // From the vaccine's page, too (Add Record + → straight to Dose Edit).
  await page.goto('/vaccines/covid19');
  await page.getByRole('link', { name: 'Add Record' }).click();
  await expect(page).toHaveURL(/\/dose\/covid19\/1$/);
});

test("Received as one of the child's custom vaccines: the date fills in, a notice asks to check with the pediatrician, and it counts as given", async ({
  page,
}) => {
  await logIn(page);
  await openChild(page, 'Sofía');
  await showSchedule(page);
  await page.getByRole('link', { name: /Tetanus.*\(Tdap\) Dose 1 Due now/ }).click();
  await expect(page.getByRole('radio', { name: 'Received', exact: true })).toBeChecked();
  await expect(page.getByRole('combobox', { name: 'Which custom vaccine?' })).toHaveCount(0);
  await page.getByRole('radio', { name: /Received as a custom vaccine/ }).check();
  const custom = page.getByRole('combobox', { name: 'Which custom vaccine?' });
  await expect(custom).toHaveValue('');
  await expect(page.getByText(/Check with your pediatrician that this vaccine counts/)).toHaveCount(0);
  // Required here.
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('Choose the custom vaccine.')).toBeVisible();
  await expect(custom).toBeFocused();

  // Sofía's BCG (entered from her record from Mexico). Its date moves with the sample data, so read it from the API.
  const bcg = await page.evaluate(async () => {
    const kids = (await (await fetch('/api/children')).json()) as Array<{ id: string; name: string }>;
    const id = kids.find((k) => k.name === 'Sofía')!.id;
    const rec = (await (await fetch(`/api/children/${id}/record`)).json()) as {
      customVaccines: Array<{ nameAsWritten: string; dateGiven: { year: number; month: number; day?: number } }>;
    };
    return rec.customVaccines.find((c) => c.nameAsWritten === 'BCG')!.dateGiven;
  });
  const optionLabel = await custom.locator('option', { hasText: /^BCG · .* · Mexico$/ }).textContent();
  await custom.selectOption({ label: optionLabel! });
  await expect(page.getByText('Check with your pediatrician that this vaccine counts as this dose on the AAP schedule.')).toBeVisible();
  const date = page.getByRole('group', { name: 'Date given' });
  await expect(date.getByLabel('Month')).toHaveValue(String(bcg.month));
  await expect(date.getByLabel(/^Day/)).toHaveCount(0); // month and year only
  await expect(date.getByLabel('Year')).toHaveValue(String(bcg.year));

  const given = new Date(Date.UTC(bcg.year, bcg.month - 1, 1)).toLocaleDateString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' });
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('link', { name: new RegExp(`Tdap\\) Dose 1 Given ${given}`) })).toBeVisible();
  await page.getByRole('link', { name: new RegExp(`Tdap\\) Dose 1 Given ${given}`) }).click();
  // Reopened, it's "Received as a custom vaccine" with that vaccine picked.
  await expect(page.getByRole('radio', { name: /Received as a custom vaccine/ })).toBeChecked();
  await expect(page.getByRole('combobox', { name: 'Which custom vaccine?' })).toHaveValue(/.+/);
});

test('Declined can apply to the rest of the series, and unchecking takes it back off', async ({ page }) => {
  await logIn(page);
  await openChild(page, 'Maya');
  await showSchedule(page);
  await page.getByRole('link', { name: /Pneumococcal \(PCV\) Dose 3 Due now/ }).click();
  await page.getByRole('radio', { name: 'Declined' }).check();
  const rest = page.getByRole('checkbox', { name: 'Also apply to the rest of this series' });
  await expect(rest).toBeChecked();
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('link', { name: 'Pneumococcal (PCV) Dose 3 Declined' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Pneumococcal (PCV) Dose 4 Declined' })).toBeVisible();

  await page.getByRole('link', { name: 'Pneumococcal (PCV) Dose 3 Declined' }).click();
  await expect(rest).toBeChecked();
  await rest.uncheck();
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('link', { name: 'Pneumococcal (PCV) Dose 3 Declined' })).toBeVisible();
  await expect(page.getByRole('link', { name: /Pneumococcal \(PCV\) Dose 4 From/ })).toBeVisible();
});

test('a delayed dose flags the child Overview and lists the vaccine on the delayed page, which opens the vaccine', async ({ page }) => {
  await logIn(page);
  await openChild(page, 'Maya');
  const flag = page.getByTestId('delayed-flag').filter({ visible: true });
  await expect(flag).toHaveCount(0); // not on a delayed schedule, nothing delayed yet

  await showSchedule(page);
  await page.getByRole('link', { name: /Diphtheria.*Dose 3 Due now/ }).click();
  await page.getByRole('radio', { name: 'Delayed (illness or other reason)' }).check();
  // A later month than the one it's recommended in (this month or earlier, since it's due now), so the delay has a length.
  const delayedTo = monthsAhead(2);
  await fillDate(page, 'New target date', monthOnly(delayedTo));
  await page.getByRole('button', { name: 'Save' }).click();
  await showOverview(page);

  await expect(flag).toContainText('Delayed or alternative schedule');
  // Just above the counts.
  const [fb, sb] = [await flag.boundingBox(), await page.getByRole('region', { name: 'Vaccine summary' }).boundingBox()];
  expect(fb!.y).toBeLessThan(sb!.y);
  await flag.getByRole('link', { name: 'See 1 delayed dose' }).click();
  await expect(page).toHaveURL(/\/child\/[^/]+\/delayed$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Delayed vaccines for Maya' })).toBeVisible();
  const row = page.getByRole('link', { name: /Diphtheria, tetanus and whooping cough \(DTaP\)/ });
  // When the AAP schedule recommends it (month and year, from the birth date) and the new date, with how long.
  await expect(row).toContainText(new RegExp(`Dose 3 · Delayed \\d+ (days?|weeks?|months?) from [A-Z][a-z]+ \\d{4} to ${monthYear(delayedTo)}`));
  await row.click();
  await expect(page).toHaveURL(/\/vaccines\/dtap$/);
});

test('Delayed shows the new date; an exemption covers the rest of the series and can be deleted', async ({ page }) => {
  await logIn(page);
  await openChild(page, 'Maya');

  await showSchedule(page);
  await page.getByRole('link', { name: /Diphtheria.*Dose 3 Due now/ }).click();
  // The choices, in order; there's no "Not given".
  await expect(page.getByRole('group', { name: 'What happened with this dose?' }).getByRole('radio')).toHaveCount(6);
  await expect(page.getByRole('radio', { name: 'Not given' })).toHaveCount(0);
  await page.getByRole('radio', { name: 'Delayed (illness or other reason)' }).check();
  await fillDate(page, 'New target date', monthOnly(inDays(14)));
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('link', { name: `Diphtheria, tetanus and whooping cough (DTaP) Dose 3 ${delayedChips(inDays(14))}` })).toBeVisible();
  // On the timeline it stays in its original place (its regular age group, "6 months"), not under its new month.
  await page.getByRole('button', { name: 'Timeline' }).filter({ visible: true }).click();
  const stage = page.getByRole('listitem').filter({ visible: true, has: page.getByRole('heading', { level: 3, name: '6 months', exact: true }) });
  await expect(stage.getByRole('link', { name: /DTaP · Dose 3 Delayed/ })).toBeVisible();
  await expect(page.getByRole('heading', { level: 3, name: monthYear(inDays(14)) }).filter({ visible: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'List' }).filter({ visible: true }).click();

  await page.getByRole('link', { name: /Pneumococcal \(PCV\) Dose 3 Due now/ }).click();
  await page.getByRole('radio', { name: 'Non-medical exemption' }).check();
  await expect(page.getByRole('checkbox', { name: 'Also apply to the rest of this series' })).toBeChecked();
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('link', { name: 'Pneumococcal (PCV) Dose 3 Exemption' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Pneumococcal (PCV) Dose 4 Exemption' })).toBeVisible();

  await page.getByRole('link', { name: 'Pneumococcal (PCV) Dose 3 Exemption' }).click();
  await page.getByRole('button', { name: 'Delete entry' }).click();
  await expect(page.getByText("Delete this entry? This can't be undone.")).toBeVisible();
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await expect(page.getByRole('link', { name: 'Pneumococcal (PCV) Dose 3 Due now' })).toBeVisible();
  await expect(page.getByRole('link', { name: /Pneumococcal \(PCV\) Dose 4 From/ })).toBeVisible();
});

test('Dose Edit: no "plan a date" choice; Declined then Not sure are last; Delayed moves the next dose back for spacing', async ({ page }) => {
  await logIn(page);
  await openChild(page, 'Maya');
  await showSchedule(page);
  // Dose 4's date follows Maya's birth date (fixture ages are relative to today), so read it from the page.
  const dose4 = page.getByRole('link', { name: /Haemophilus.*Dose 4 From / });
  await expect(dose4).toBeVisible();
  const dose4From = (await dose4.textContent())!.match(/From ([A-Z][a-z]+ \d{4})/)![1];
  await page.getByRole('link', { name: /Haemophilus.*Dose 3 Due now/ }).click();
  const choices = page.getByRole('group', { name: 'What happened with this dose?' }).getByRole('radio');
  // No "Not given"; Received as a custom vaccine is second. Hib 3 can be not needed (a dose at 15 months or older is the
  // last one), so "Not needed" is offered after Declined.
  await expect(choices).toHaveCount(7);
  await expect(choices.nth(1)).toHaveAccessibleName('Received as a custom vaccine (for example, vaccines given outside the US)');
  await expect(choices.nth(4)).toHaveAccessibleName('Declined');
  await expect(choices.nth(5)).toHaveAccessibleName("Not needed (your pediatrician said this dose isn't needed)");
  await expect(choices.last()).toHaveAccessibleName('Not sure');
  await expect(page.getByRole('radio', { name: 'Not yet, plan a date' })).toHaveCount(0);

  // Dose 4 must be at least 8 weeks after dose 3, so delaying dose 3 to ~300 days out moves it.
  const later = inDays(300);
  await page.getByRole('radio', { name: 'Delayed (illness or other reason)' }).check();
  await fillDate(page, 'New target date', monthOnly(later));
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page).toHaveURL(/\?tab=schedule&view=list$/);
  await expect(page.getByRole('link', { name: `Haemophilus influenzae type b (Hib) Dose 3 ${delayedChips(later)}` })).toBeVisible();
  await expect(page.getByRole('link', { name: new RegExp(`Haemophilus.*Dose 4 From ${dose4From}`) })).toHaveCount(0);
  // The moved dose says it's delayed too (month and year), and counts on the child's delayed list.
  const moved = new Date(later.getFullYear(), later.getMonth(), 1); // the Delayed month, from its 1st
  moved.setDate(moved.getDate() + 56); // 8 weeks after the new dose 3 date
  const movedMonth = moved.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
  await expect(page.getByRole('link', { name: `Haemophilus influenzae type b (Hib) Dose 4 Delayed From ${movedMonth}` })).toBeVisible();

  // Declined: the chip says so.
  await page.getByRole('link', { name: /Pneumococcal \(PCV\) Dose 3 Due now/ }).click();
  await page.getByRole('radio', { name: 'Declined' }).check();
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('link', { name: 'Pneumococcal (PCV) Dose 3 Declined' })).toBeVisible();
});

test('a note for the doctor becomes a question', async ({ page }) => {
  await logIn(page);
  await openChild(page, 'Maya');
  await showSchedule(page);
  await page.getByRole('link', { name: /Hib.*Dose 3 Due now/ }).click();
  await fillDate(page, 'Date given', monthOnly(new Date()));
  await page.getByRole('textbox', { name: 'Note for the doctor (optional)' }).fill('She had a fever the next day. Is that normal?');
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Maya' })).toBeVisible();
  await openVisitPrep(page, 'Maya');
  await expect(vpQuestions(page)).toContainText('She had a fever the next day.');
});

test('Add to record: switcher at the top (not the editing bar), Scan beside the title, action bar instead of the tab bar', async ({ page }) => {
  await logIn(page);
  await openChild(page, 'Maya');
  await page.getByRole('link', { name: 'Add Record' }).click();
  await expect(currentChild(page, 'Maya')).toBeVisible();
  await expect(page.getByTestId('editing-banner')).toHaveCount(0);
  await expect(page.getByRole('navigation', { name: 'Main' })).toHaveCount(0);

  // Scan a record is beside the title, or (when "Create a Record for <name>" fills a phone's width) just below it, on the left.
  const h1 = page.getByRole('heading', { level: 1, name: /^Create a Record for / });
  const scan = page.getByRole('main').getByRole('link', { name: 'Scan a record', exact: true });
  const [hb, sb] = [await h1.boundingBox(), await scan.boundingBox()];
  const beside = Math.abs(hb!.y + hb!.height / 2 - (sb!.y + sb!.height / 2)) < 12 && sb!.x > hb!.x + hb!.width;
  const below = sb!.y >= hb!.y + hb!.height - 2 && Math.abs(sb!.x - hb!.x) < 2;
  expect(beside || below).toBe(true);

  // Below the search: "Can't find what you're looking for?" with a plain link row (not a button).
  const custom = page.getByRole('region', { name: "Can't find what you're looking for?" }).filter({ visible: true });
  await expect(custom).toContainText('Add international vaccines');
  await expect(custom.getByRole('link', { name: 'Add a Custom Vaccine' })).not.toHaveAttribute('data-button');
  const [search, cb] = [await page.getByRole('searchbox', { name: 'Search vaccines' }).filter({ visible: true }).boundingBox(), await custom.boundingBox()];
  expect(cb!.y).toBeGreaterThan(search!.y);

  // Cancel is the only button in a bar fixed just above the tab bar.
  const bar = page.getByTestId('add-bar').filter({ visible: true });
  await expect(bar.getByRole('link')).toHaveText(['Cancel']);
  await expect(bar.getByRole('link', { name: 'Cancel' })).toHaveAttribute('data-button', 'secondary');
  const b = await bar.boundingBox();
  expect(Math.abs(b!.y + b!.height - page.viewportSize()!.height)).toBeLessThanOrEqual(2); // at the bottom edge
  expect(await bar.evaluate((el) => getComputedStyle(el).position)).toBe('fixed');

  // Switching child stays on Add to record, for the new child.
  await pickChild(page, 'Leo');
  // …and Cancel now goes to the new child's page.
  await expect(page).toHaveURL(/\/child\/([^/]+)\/add\?from=%2Fchild%2F\1$/);
  await expect(currentChild(page, 'Leo')).toBeVisible();
});

test('Add to record: Cancel goes back where it was opened from (Home or the child page)', async ({ page }) => {
  await logIn(page);
  // From Home (Add Record).
  await page.getByRole('button', { name: 'Add Record', exact: true }).click();
  await page.getByRole('dialog', { name: 'Add to a record' }).getByRole('button', { name: 'Leo', exact: true }).click();
  await expect(page).toHaveURL(/\/child\/[^/]+\/add\?from=%2F$/);
  await page.getByTestId('add-bar').filter({ visible: true }).getByRole('link', { name: 'Cancel' }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Child Status' })).toBeVisible();

  // From a child's schedule page.
  await openChild(page, 'Ava');
  const avaUrl = page.url();
  await page.getByRole('link', { name: 'Add Record' }).click();
  await page.getByTestId('add-bar').filter({ visible: true }).getByRole('link', { name: 'Cancel' }).click();
  await expect(page).toHaveURL(avaUrl);
  await expect(page.getByRole('heading', { level: 1, name: 'Ava' })).toBeVisible();
});

test('Scan → Cancel → Add to record → Cancel goes to the child page, not back to Scan', async ({ page }) => {
  await logIn(page);
  await openChild(page, 'Ava');
  const avaUrl = page.url();
  await page.getByRole('link', { name: 'Add Record' }).click();
  await page.getByRole('main').getByRole('link', { name: 'Scan a record', exact: true }).filter({ visible: true }).click();
  await expect(page).toHaveURL(/\/add\/scan$/);
  await page.getByRole('link', { name: 'Cancel' }).filter({ visible: true }).click();
  await expect(page).toHaveURL(/\/add(\?|$)/);
  await page.getByTestId('add-bar').filter({ visible: true }).getByRole('link', { name: 'Cancel' }).click();
  await expect(page).toHaveURL(avaUrl);
  await expect(page.getByRole('heading', { level: 1, name: 'Ava' })).toBeVisible();
});

test('Noah (9, behind on DTaP): Td/Tdap catch-up on the Tdap series, recorded as Td or Tdap by date; Not needed only where a rule could apply', async ({
  page,
}) => {
  await logIn(page);
  await openChild(page, 'Noah');
  await showSchedule(page);
  // DTaP 1–2 given in infancy: 4 doses in all. From 7, DTaP 3–4 are now Td or Tdap, and DTaP 5 isn't needed.
  await expect(page.getByRole('link', { name: 'Diphtheria, tetanus and whooping cough (DTaP) Dose 3 Now given as Td or Tdap' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Diphtheria, tetanus and whooping cough (DTaP) Dose 4 Now given as Td or Tdap' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Diphtheria, tetanus and whooping cough (DTaP) Dose 5 Not needed' })).toBeVisible();
  // The catch-up doses are on Tdap, then the 11–12 booster.
  await expect(page.getByRole('link', { name: /\(Tdap\) Dose 1 Overdue · Tdap or Td/ })).toBeVisible();
  // Only the first is overdue: the second can't be given until 6 months after it.
  await expect(page.getByRole('link', { name: /\(Tdap\) Dose 2 From .* · Tdap or Td/ })).toBeVisible();
  await expect(page.getByRole('link', { name: /\(Tdap\) Dose 3 From/ })).toBeVisible();
  // Hib 3 at 16 months, IPV 3 at 4 years: the next dose isn't needed.
  await expect(page.getByRole('link', { name: /Haemophilus.*Dose 4 Not needed/ })).toBeVisible();
  await expect(page.getByRole('link', { name: /Polio.*Dose 4 Not needed/ })).toBeVisible();

  // Dose Edit for a catch-up dose: its window, a note, and no "Not needed" (it's always needed).
  await page.getByRole('link', { name: /\(Tdap\) Dose 1 Overdue/ }).click();
  await expect(page.getByText('Catch-up from 7 years (Tdap or Td)').filter({ visible: true })).toBeVisible();
  await expect(
    page.getByText('Noah is 7 or older and behind on DTaP, so this catch-up dose is Tdap or Td.', { exact: false }).filter({ visible: true }),
  ).toBeVisible();
  await expect(page.getByRole('radio', { name: /^Not needed/ })).toHaveCount(0);
  await page
    .getByRole('link', { name: 'Cancel' })
    .or(page.getByRole('button', { name: 'Cancel' }))
    .filter({ visible: true })
    .click();

  // A Td recorded from Add to record (search "Td") fills the first catch-up dose: the app works it out from the date.
  await page.getByRole('link', { name: 'Add Record' }).filter({ visible: true }).first().click();
  await page.getByRole('searchbox').fill('Td');
  await page
    .getByRole('link', { name: /Tetanus and diphtheria \(Td\)/ })
    .or(page.getByRole('button', { name: /Tetanus and diphtheria \(Td\)/ }))
    .first()
    .click();
  await expect(page).toHaveURL(/\/dose\/td\/1$/);
  const lastMonth = new Date();
  lastMonth.setUTCDate(1);
  lastMonth.setUTCMonth(lastMonth.getUTCMonth() - 1);
  const month = lastMonth.toLocaleDateString('en-US', { month: 'long', timeZone: 'UTC' });
  await fillDate(page, 'Date given', { month, year: String(lastMonth.getUTCFullYear()) });
  await page.getByRole('button', { name: 'Save' }).click();
  await showSchedule(page);
  await expect(page.getByRole('link', { name: new RegExp(`\\(Tdap\\) Dose 1 Given ${month} ${lastMonth.getUTCFullYear()}`) })).toBeVisible();
  // The last catch-up dose is 6 months after it.
  await expect(page.getByRole('link', { name: /\(Tdap\) Dose 2 From .* · Tdap or Td/ })).toBeVisible();

  // DTaP 5 can be not needed: the choice is there.
  await page.getByRole('link', { name: /DTaP\) Dose 5 Not needed/ }).click();
  await expect(page.getByRole('radio', { name: /^Not needed/ })).toHaveCount(1);
});
