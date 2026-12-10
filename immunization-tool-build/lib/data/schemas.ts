// Zod schemas for the seed data files in data/. Validated at build time by
// scripts/validate-data.ts (SPEC.md §5b) and in unit tests.
import { z } from 'zod';

export const ageSchema = z.object({
  value: z.number().nonnegative(),
  unit: z.enum(['days', 'weeks', 'months', 'years']),
});

const ageWindowSchema = z.object({ start: ageSchema, end: ageSchema });

/** Kinds of appointment a caregiver can set (Visit Prep shows the vaccines offered at each). */
export const appointmentTypeSchema = z.enum(['checkup', 'seasonal']);

const localizedText = z.object({ en: z.string().min(1), es: z.string().min(1) });

// ---------- data/schedule/aap-2026.json ----------

export const scheduleDoseSchema = z
  .object({
    dose: z.number().int().positive(),
    label: z.string(),
    // null for doses timed from the previous dose (e.g. HPV dose 2)
    window: ageWindowSchema.nullable().optional(),
    overdueFrom: ageSchema.nullable().optional(),
    windowRelativeToPrevious: ageWindowSchema.optional(),
    overdueRelativeToPrevious: ageSchema.optional(),
    minimumAge: ageSchema.optional(),
    minimumIntervalFromPrevious: ageSchema.optional(),
    /** Per-vaccine spacing from an earlier dose that isn't the previous one (e.g. HepB 3: at least 16 weeks after dose 1). */
    minimumIntervalFromDose: z.array(z.object({ dose: z.number().int().positive(), interval: ageSchema })).optional(),
    maximumAge: ageSchema.optional(),
    /**
     * Not needed when the previous dose was given at or after this age (and, with previousDoseAfterDose, at least
     * that interval after the named dose). Table 2: DTaP 5, IPV 4, MenACWY 2.
     */
    notNeededIf: z
      .object({
        previousDoseGivenFromAge: ageSchema,
        previousDoseAfterDose: z.object({ dose: z.number().int().positive(), interval: ageSchema }).optional(),
      })
      .optional(),
    /**
     * A dose given sooner than minimumIntervalFromPrevious still counts if at least this long after the previous dose
     * (it's only flagged below this). Table 2: DTaP 4 given early by mistake (4 months), varicella 2 (4 weeks).
     */
    countsIfIntervalAtLeast: ageSchema.optional(),
    /** From this age the minimum interval from the previous dose is shorter (varicella 2: 4 weeks from 13 years). */
    minimumIntervalFromAge: z.object({ fromAge: ageSchema, interval: ageSchema }).optional(),
    /**
     * Given at or after `age` (or still missing once the child is that age, with history entered), this dose is the
     * series' last one: later doses aren't needed, and it's spaced `minimumIntervalFromPrevious` from the previous dose.
     * Hib 3 (12 months, 8 weeks), IPV 3 (4 years, 6 months).
     */
    finalFromAge: z.object({ age: ageSchema, minimumIntervalFromPrevious: ageSchema }).optional(),
    note: z.string().optional(),
  })
  .refine((d) => d.window || d.windowRelativeToPrevious, {
    message: 'A dose needs window or windowRelativeToPrevious',
  })
  .refine((d) => (d.window ? !!d.overdueFrom : !!d.overdueRelativeToPrevious), {
    message: 'A dose needs an overdue threshold matching its window type',
  });

/** Timing that replaces a dose's own when a series rule applies (lateStart). */
const doseOverrideSchema = z.object({
  dose: z.number().int().positive(),
  window: ageWindowSchema.optional(),
  overdueFrom: ageSchema.optional(),
  windowRelativeToPrevious: ageWindowSchema.optional(),
  overdueRelativeToPrevious: ageSchema.optional(),
  minimumAge: ageSchema.optional(),
  minimumIntervalFromPrevious: ageSchema.optional(),
  minimumIntervalFromDose: z.array(z.object({ dose: z.number().int().positive(), interval: ageSchema })).optional(),
});

export const scheduleSeriesSchema = z.object({
  vaccineId: z.string(),
  catchUpThrough: ageSchema.nullable().optional(),
  seriesVariants: z.record(z.string(), z.number()).optional(),
  /** Doses most children get. Later entries in `doses` are only for the rules below (HPV 3, IPV 5). Default: all. */
  routineDoses: z.number().int().positive().optional(),
  /**
   * A different series by the age at dose 1 (Notes): from `firstDoseFrom` (and before `firstDoseBefore`), `totalDoses`
   * in all, with these doses' timing replaced. Hib from 7 and 12 months, PCV from 12 months, HPV from 15 years.
   */
  lateStart: z
    .array(
      z.object({
        firstDoseFrom: ageSchema,
        firstDoseBefore: ageSchema.optional(),
        totalDoses: z.number().int().positive(),
        doses: z.array(doseOverrideSchema).default([]),
        note: z.string().optional(),
      }),
    )
    .optional(),
  /** The last dose must be at or after this age: when every routine dose was given before it, one more dose is needed (IPV: 4 years). */
  lastDoseFromAge: ageSchema.optional(),
  /**
   * Doses given before this age don't count for this series (MenACWY: 10 years). They stay on the record,
   * flagged, and the series' doses follow them.
   */
  countsFromAge: ageSchema.optional(),
  maximumAgeForFinalDose: ageSchema.optional(),
  /** Hib (15 months), PCV (24 months): a dose given at or after this age is the last one; a child this age or older needs only one more. */
  finalDoseFromAge: ageSchema.optional(),
  /**
   * Doses the caregiver can record as not needed when the pediatrician says so and the app can't tell on its own
   * (rotavirus 3 with the 2-dose brand; varicella with evidence of immunity). No `doses`: the whole series, and a dose
   * recorded as not needed covers the later ones.
   */
  notNeededByPediatrician: z.object({ doses: z.array(z.number().int().positive()).optional(), reason: z.string() }).optional(),
  note: z.string().optional(),
  /**
   * Td/Tdap catch-up for older children behind on another vaccine (Table 2's Td/Tdap row, 7–18 years; on the tdap
   * series, for DTaP). From `fromAge` the other vaccine's missing doses are given as this one instead. Doses needed in
   * all (the other vaccine's doses given + catch-up): `ifBefore` when its first dose was before `firstDoseBefore`.
   * Each catch-up dose follows the previous dose by `interval`, the last by `finalInterval`. Doses recorded as this
   * vaccine or `alsoRecordedAs` (Td) at `fromAge` or older fill the catch-up doses in date order; `boosterFromAge`:
   * the first one of this vaccine at that age or older is also this series' own dose (the 11–12 booster).
   */
  catchUpFor: z
    .object({
      vaccineId: z.string(),
      alsoRecordedAs: z.array(z.string()).default([]),
      fromAge: ageSchema,
      through: ageSchema,
      totalDoses: z.object({ firstDoseBefore: ageSchema, ifBefore: z.number().int().positive(), otherwise: z.number().int().positive() }),
      interval: ageSchema,
      finalInterval: ageSchema,
      boosterFromAge: ageSchema,
      note: z.string().optional(),
    })
    .optional(),
  doses: z.array(scheduleDoseSchema).min(1),
});

export const scheduleDataSchema = z.object({
  sample: z.boolean(),
  version: z.string(),
  effectiveDate: z.iso.date(),
  rules: z.record(z.string(), z.string()),
  series: z.array(scheduleSeriesSchema).min(1),
  annual: z.array(
    z.object({
      vaccineId: z.string(),
      startAge: ageSchema,
      routineThrough: ageSchema.optional(),
      season: z.object({ startMonth: z.number().int().min(1).max(12), endMonth: z.number().int().min(1).max(12) }).optional(),
      /**
       * Two doses this season, `interval` apart, for children under `underAge` (at this season's first dose) with
       * fewer than `fewerThanPriorDoses` doses before the 1st of `priorBeforeMonth` (in the season's first year;
       * none recorded counts as none). Flu: under 9 years, fewer than 2 before July 1. COVID-19: under 24 months, none before.
       */
      twoDoses: z
        .object({
          underAge: ageSchema,
          fewerThanPriorDoses: z.number().int().positive(),
          priorBeforeMonth: z.number().int().min(1).max(12),
          interval: ageSchema,
        })
        .optional(),
      rule: z.string(),
      overdue: z.string(),
      /** Appointment types this vaccine is offered at (series are always checkups). */
      appointmentTypes: z.array(appointmentTypeSchema).min(1),
    }),
  ),
  conditional: z.array(z.object({ vaccineId: z.string(), rule: z.string(), appShows: z.string(), appointmentTypes: z.array(appointmentTypeSchema).min(1) })),
});

// ---------- data/vaccines/catalog.json ----------

/** A fact-sheet paragraph (string) or bullet list (array of strings). */
const factBlockSchema = z.union([z.string().min(1), z.array(z.string().min(1)).min(1)]);

/** One language of a vaccine's fact sheet: AAP's "Immunization Facts for Families" headings, in its order. */
const factSheetTextSchema = z.object({
  intro: z.string().min(1),
  /** The sheet's statistic callout ("97%" + a sentence), shown after the first section. */
  keyFact: z.object({ figure: z.string().min(1), text: z.string().min(1) }).nullable(),
  sections: z
    .array(
      z.object({
        /** Which fact-sheet section this is; the page puts the dose table after `who`. */
        kind: z.enum(['protects', 'why', 'who', 'spread', 'sideEffects', 'other']),
        heading: z.string().min(1),
        body: z.array(factBlockSchema).min(1),
      }),
    )
    .min(1),
});

/** Vaccine page content, from AAP's fact sheet or (where there's none yet) HealthyChildren.org. */
export const factSheetSchema = z.object({
  source: z.object({
    kind: z.enum(['aapFactSheet', 'healthyChildren']),
    updated: z.iso.date().nullable(),
    url: z.object({ en: z.url().nullable(), es: z.url().nullable() }),
  }),
  en: factSheetTextSchema,
  es: factSheetTextSchema,
});

export const vaccineSchema = z.object({
  id: z.string(),
  sample: z.boolean(),
  abbreviation: z.string(),
  name: localizedText,
  searchAliases: z.object({ en: z.array(z.string()), es: z.array(z.string()) }),
  /** One line on what it protects against (used where a vaccine is listed, e.g. the schedule's "why"). */
  protectsAgainst: localizedText,
  factSheet: factSheetSchema,
  productNames: z.array(z.string()),
  links: z.object({ healthyChildren: z.url().nullable(), aapFactSheet: z.url().nullable() }),
});

export const catalogSchema = z.object({
  sample: z.boolean(),
  note: z.string().optional(),
  vaccines: z.array(vaccineSchema).min(1),
});

// ---------- data/fixtures/*.json ----------

const fixtureAgeSchema = ageSchema.extend({ plusDays: z.number().int().optional() });

export const fixtureChildSchema = z.object({
  key: z.string(),
  name: z.string(),
  ageToday: fixtureAgeSchema,
  source: z.enum(['myAccount', 'manual']),
  scenario: z.string(),
  pediatrician: z.object({ name: z.string().optional(), practice: z.string().optional(), phone: z.string().optional() }).nullable().optional(),
  priorReactions: z.string().optional(),
  /** Spanish versions of free text, used for Spanish-language sample accounts. */
  priorReactionsEs: z.string().optional(),
  recordsFromAbroad: z.boolean().optional(),
  medicalConditions: z.string().optional(),
  appointments: z.array(z.object({ daysFromToday: z.number().int(), type: appointmentTypeSchema })).optional(),
  doses: z
    .array(
      z.object({
        vaccineId: z.string(),
        doseNumber: z.number().int().positive(),
        status: z.enum(['received', 'notSure', 'postponed', 'notGiven', 'declined', 'exemption', 'planned', 'notNeeded']),
        ageGiven: ageSchema.optional(),
      }),
    )
    .default([]),
  customVaccines: z
    .array(
      z.object({
        nameAsWritten: z.string(),
        country: z.string().optional(),
        ageGiven: ageSchema,
        doseNotes: z.string().optional(),
        doseNotesEs: z.string().optional(),
      }),
    )
    .default([]),
  questions: z
    .array(
      z.object({
        text: z.string(),
        textEs: z.string().optional(),
        vaccineId: z.string().optional(),
        origin: z.enum(['manual', 'notSure', 'doseNote', 'customVaccine', 'vaccineDetail']),
        resolved: z.boolean().optional(),
        answer: z.string().optional(),
        answerEs: z.string().optional(),
      }),
    )
    .default([]),
});

export const fixtureAccountSchema = z.object({
  key: z.string(),
  description: z.string(),
  locale: z.enum(['en', 'es']),
  agreementAccepted: z.boolean(),
  onboardingComplete: z.boolean(),
  children: z.array(z.string()),
  myAccountChildren: z.array(z.string()).optional(),
  reminders: z
    .object({
      sms: z.object({ enabled: z.boolean(), phone: z.string().optional() }),
      email: z.object({ enabled: z.boolean(), address: z.string().optional() }),
      leadTimeDays: z.number().int().nonnegative(),
      perChild: z.record(z.string(), z.boolean()),
    })
    .optional(),
});

export const fixturesSchema = z.object({
  sample: z.boolean(),
  accounts: z.array(fixtureAccountSchema),
  children: z.array(fixtureChildSchema),
});

export const scanFixtureSchema = z.object({
  sample: z.boolean(),
  forChild: z.string(),
  extracted: z.array(
    z.object({
      rawName: z.string(),
      rawDate: z.string(),
      matchedVaccineId: z.string().optional(),
      dateAmbiguous: z.boolean(),
      confidence: z.number().min(0).max(1),
      flags: z.array(z.enum(['unrecognized', 'ambiguousDate', 'beforeBirth', 'intervalTooShort', 'duplicate'])),
    }),
  ),
});

export type ScheduleData = z.infer<typeof scheduleDataSchema>;
export type ScheduleSeries = z.infer<typeof scheduleSeriesSchema>;
export type ScheduleDose = z.infer<typeof scheduleDoseSchema>;
export type DoseOverride = z.infer<typeof doseOverrideSchema>;
export type Vaccine = z.infer<typeof vaccineSchema>;
export type FactSheetText = Vaccine['factSheet']['en'];
export type Catalog = z.infer<typeof catalogSchema>;
export type Fixtures = z.infer<typeof fixturesSchema>;
export type FixtureChild = z.infer<typeof fixtureChildSchema>;
export type FixtureAccount = z.infer<typeof fixtureAccountSchema>;
export type ScanFixture = z.infer<typeof scanFixtureSchema>;
