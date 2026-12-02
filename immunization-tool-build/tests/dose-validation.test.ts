import { describe, expect, it } from 'vitest';
import { schedule } from '@/lib/data';
import { emptyDateInput, isoToDateInput } from '@/lib/dates';
import { validateCustomVaccine, validateDoseForm, type DoseFormValues } from '@/lib/validation/dose';

const dob = '2026-01-10';
const today = '2026-11-23';
const doseData = (v: string, n: number) => schedule.series.find((s) => s.vaccineId === v)!.doses.find((d) => d.dose === n)!;
const form = (over: Partial<DoseFormValues>): DoseFormValues => ({
  status: 'received',
  dateGiven: emptyDateInput,
  postponedUntil: emptyDateInput,
  applyToRest: true,
  reactionNotes: '',
  doctorNote: '',
  ...over,
});

describe('Dose Edit validation (SPEC.md §6.4)', () => {
  it('requires a month and year for a received dose; the day is ignored and it is stored as the 1st', () => {
    expect(validateDoseForm(form({}), { dob, today }).errors).toEqual({ dateGiven: 'monthRequired' });
    expect(validateDoseForm(form({ dateGiven: { year: '26', month: '2', day: '' } }), { dob, today }).errors).toEqual({ dateGiven: 'dateInvalid' });
    expect(validateDoseForm(form({ dateGiven: { year: '2026', month: '2', day: '30' } }), { dob, today }).dates).toEqual({ dateGiven: '2026-02-01' });
  });

  it('blocks a month before the birth month or after this month', () => {
    const ctx = { dob, today, dose: doseData('hepb', 1) };
    expect(validateDoseForm(form({ dateGiven: isoToDateInput('2025-12-01') }), ctx).errors.dateGiven).toBe('beforeBirth');
    expect(validateDoseForm(form({ dateGiven: isoToDateInput('2026-12-01') }), ctx).errors.dateGiven).toBe('inFuture');
    // The birth month and this month are fine.
    expect(validateDoseForm(form({ dateGiven: isoToDateInput('2026-01-01') }), ctx).valid).toBe(true);
    expect(validateDoseForm(form({ dateGiven: isoToDateInput('2026-11-01') }), ctx).valid).toBe(true);
  });

  it('warns, without blocking, only when the whole month is before the minimum age or too soon after the previous dose', () => {
    // Rotavirus 1: minimum age 6 weeks = Feb 21. January is too early; February might not be.
    const early = validateDoseForm(form({ dateGiven: isoToDateInput('2026-01-01') }), { dob, today, dose: doseData('rotavirus', 1) });
    expect(early).toMatchObject({ valid: true, warnings: ['beforeMinimumAge'], dates: { dateGiven: '2026-01-01' } });
    expect(validateDoseForm(form({ dateGiven: isoToDateInput('2026-02-01') }), { dob, today, dose: doseData('rotavirus', 1) }).warnings).toEqual([]);
    // HepA 2: at least 6 months after dose 1 (March 2026), so not before September.
    const close = validateDoseForm(form({ dateGiven: isoToDateInput('2026-06-01') }), {
      dob: '2025-01-10',
      today,
      dose: doseData('hepa', 2),
      previousDate: '2026-03-01',
    });
    expect(close).toMatchObject({ valid: true, warnings: ['intervalTooShort'] });
  });

  it('checks dates for vaccines outside the dose series (flu) against birth and today only', () => {
    expect(validateDoseForm(form({ dateGiven: isoToDateInput('2026-10-01') }), { dob, today })).toMatchObject({ valid: true, warnings: [] });
    expect(validateDoseForm(form({ dateGiven: isoToDateInput('2025-10-01') }), { dob, today }).errors.dateGiven).toBe('beforeBirth');
  });

  it('needs a new month and year, this month or later, when delayed (postponed); the day is ignored', () => {
    expect(validateDoseForm(form({ status: 'postponed' }), { dob, today }).errors).toEqual({ postponedUntil: 'monthRequired' });
    expect(validateDoseForm(form({ status: 'postponed', postponedUntil: isoToDateInput('2026-10-31') }), { dob, today }).errors).toEqual({
      postponedUntil: 'monthInPast',
    });
    // Earlier this month is fine: it's the month that counts. Stored as the 1st.
    expect(validateDoseForm(form({ status: 'postponed', postponedUntil: isoToDateInput('2026-11-02') }), { dob, today })).toMatchObject({
      valid: true,
      dates: { postponedUntil: '2026-11-01' },
    });
    expect(validateDoseForm(form({ status: 'postponed', postponedUntil: { year: '2027', month: '3', day: '' } }), { dob, today }).dates.postponedUntil).toBe(
      '2027-03-01',
    );
  });

  it('needs no date for not sure, not given or exemption', () => {
    for (const status of ['notSure', 'notGiven', 'declined', 'exemption'] as const) {
      expect(validateDoseForm(form({ status }), { dob, today }).valid).toBe(true);
    }
  });
});

describe('Custom Vaccine validation (SPEC.md §6.4d)', () => {
  const ctx = { dob: '2014-09-24', today: '2026-11-23' };
  it('needs the name as written and a month and year; the day is optional', () => {
    expect(validateCustomVaccine({ nameAsWritten: '', dateGiven: emptyDateInput }, ctx).errors).toEqual({
      nameAsWritten: 'nameRequired',
      dateGiven: 'dateRequired',
    });
    expect(validateCustomVaccine({ nameAsWritten: 'BCG', dateGiven: { year: '2014', month: '9', day: '' } }, ctx)).toMatchObject({
      valid: true,
      parts: { year: 2014, month: 9 },
    });
    // Month and year only: a day is dropped.
    expect(validateCustomVaccine({ nameAsWritten: 'BCG', dateGiven: { year: '2014', month: '9', day: '26' } }, ctx).parts).toEqual({ year: 2014, month: 9 });
  });

  it('rejects dates before birth or in the future', () => {
    expect(validateCustomVaccine({ nameAsWritten: 'BCG', dateGiven: { year: '2014', month: '8', day: '' } }, ctx).errors.dateGiven).toBe('beforeBirth');
    expect(validateCustomVaccine({ nameAsWritten: 'BCG', dateGiven: { year: '2027', month: '1', day: '' } }, ctx).errors.dateGiven).toBe('inFuture');
  });
});
