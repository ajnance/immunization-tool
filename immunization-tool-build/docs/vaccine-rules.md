# Vaccine rules reference

A reference for developers: every rule about an individual vaccine that affects its status, where it sits on the schedule, when a child is too old for it, and when a different vaccine is given instead.

- **Source:** AAP, _Recommended Child and Adolescent Immunization Schedule for Ages 18 Years or Younger, United States, 2026_ (updated September 2, 2026): Table 1 (routine ages), Table 2 (catch-up minimum ages and intervals) and the Notes.
- **In the app:** the rules live in `data/schedule/aap-2026.json` and are applied by `lib/schedule/engine.ts`. Never hard-code them in components.
- **Status:** the schedule data is still SAMPLE DATA until AAP's clinical team reviews it.

Each rule is tagged with how the app handles it:

| Tag                 | Meaning                                                          |
| ------------------- | ---------------------------------------------------------------- |
| **In app**          | The data and engine apply this rule.                             |
| **Differs**         | The app applies a version of this rule that doesn't match AAP.   |
| **Not modeled yet** | AAP rule the app doesn't apply.                                  |
| **App rule**        | The app's own rule; AAP doesn't state it. Needs clinical review. |

---

## 1. Rules for every vaccine

### Reading ages and intervals

- A range like "12–15 months" means 12 **through** 15 months (AAP Notes).
- 4 weeks = 28 days. Intervals of 4 months or more are counted in calendar months (AAP Notes).
- "Through 18 years" ends on the 19th birthday. **In app** (`catchUpThrough` is inclusive).
- Given dates are month and year only, stored as the 1st of the month. Date checks compare whole months: a dose is "too early" only if the whole month is before the limit. **In app** (`checkDoseDate`).

### Dose states

| State                   | When                                                                                                                              |
| ----------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| `received`              | A Received record exists. Shown as "Given March 2026".                                                                            |
| `upcoming`              | The dose's window opens in the future (or, for a dose timed from the previous dose, that dose isn't given yet).                   |
| `dueNow`                | From the window's start through the day before it's overdue.                                                                      |
| `overdue`               | From the overdue date on, not received, **and** the child has history for this vaccine or the window opened after tracking began. |
| `notEntered`            | Its window ended before tracking began and nothing is recorded. Never counted as overdue.                                         |
| `needsInfo`             | The caregiver marked the dose Not sure.                                                                                           |
| `postponed`             | Marked Delayed, with a new month and year.                                                                                        |
| `exempt`                | A non-medical exemption is recorded (it covers that dose and every later one).                                                    |
| `declined` / `notGiven` | The caregiver chose not to have it / recorded it as not given. Never overdue.                                                     |
| `notNeeded`             | A catch-up rule makes it unnecessary, or the caregiver recorded that the pediatrician said so.                                    |
| `noLongerRecommended`   | Past the vaccine's catch-up age (or rotavirus's maximum age). Never overdue.                                                      |

The order the engine checks them in: received → exempt → needsInfo → notGiven → declined → postponed → notNeeded → past the age limit → upcoming → dueNow → overdue / notEntered.

### When a dose becomes overdue

- **A dose with an age range** (e.g. 12–15 months): due through the end of the range, overdue from the first age after it (16 months). **In app** (`overdueFrom` in the data).
- **A dose at a single age** (e.g. 2 months): overdue 1 month after that age (3 months). Based on Table 2's "more than 1 month behind". **App rule.**
- **History rule:** a missed dose counts as overdue only if a dose of that vaccine is recorded as Received, or the window opened after the child was added to the app. Otherwise it's Not entered, because missing history isn't a missed dose. Not sure, Delayed, Declined and exemption entries don't count as history. **App rule.**

### Catch-up and spacing

- **Never restart a series**, however long it's been since the last dose (Table 2). **In app.**
- **Minimum interval:** a dose can't be given before its minimum interval after the previous dose, its spacing from other earlier doses (e.g. HepB 3: 16 weeks after dose 1), or its minimum age. A late or Delayed dose pushes the next one back by these limits, and the push carries down the series. A pushed dose gets at least 1 month before it's overdue. **In app.**
- **Too old:** once a child is past a vaccine's catch-up age, missing doses are "no longer recommended", not overdue. The chip reads "{name} is past the age limit for starting this vaccine" (none received) or "…for the doses left in this series" (some received). **In app.**
- **Combination vaccines** (Pediarix, Pentacel, Vaxelis, Kinrix/Quadracel, ProQuad) count toward each vaccine they contain. AAP prefers them over separate shots when appropriate. **Not modeled yet:** a dose is recorded against one vaccine only, and search doesn't find these brand names.

### Seasonal and conditional vaccines

Flu, COVID-19, RSV antibody, MenB and mpox never make a child overdue and never change the child's overall status. They're reported separately (`seasonal` in the engine's output) with these states: `dueThisSeason`, `received`, `outOfSeason`, `notYetEligible`, `askPediatrician`. **In app.**

### Appointment types (Visit Prep)

Appointments are a checkup or a seasonal vaccination visit. Visit Prep shows the vaccines offered at the picked appointment (`vaccinesForAppointment` in the engine, computed at the appointment date): routine series doses due or overdue then go with checkups; annual and conditional vaccines list their types in `appointmentTypes` in `data/schedule/`: flu and the RSV antibody at seasonal visits only; COVID-19, MenB and mpox at both, since they can be given any time of year. Seasonal vaccines show only while `dueThisSeason`. **App rule.**

---

## 2. Routine series

### Hepatitis B (HepB)

| Dose | Recommended | Overdue from | Minimum age | Minimum interval                                   |
| ---- | ----------- | ------------ | ----------- | -------------------------------------------------- |
| 1    | Birth       | 1 month      | Birth       | —                                                  |
| 2    | 1–2 months  | 3 months     | —           | 4 weeks after dose 1                               |
| 3    | 6–18 months | 19 months    | 24 weeks    | 8 weeks after dose 2 **and** 16 weeks after dose 1 |

- **Catch-up through 18 years.** Unvaccinated children get a 3-dose series at 0, 1–2 and 6 months. **In app.**
- **4 doses** are allowed when a combination vaccine containing HepB is used after the birth dose. The final (3rd or 4th) dose still needs a minimum age of 24 weeks. **Not modeled yet:** the series has 3 doses.
- **Ages 11–15:** a 2-dose schedule (adult Recombivax HB, at least 4 months apart) is an alternative. **Not modeled yet.**

### Rotavirus (RV)

| Dose | Recommended | Overdue from | Minimum age | Minimum interval |
| ---- | ----------- | ------------ | ----------- | ---------------- |
| 1    | 2 months    | 3 months     | 6 weeks     | —                |
| 2    | 4 months    | 5 months     | —           | 4 weeks          |
| 3    | 6 months    | 7 months     | —           | 4 weeks          |

- **Too old to start:** don't start the series on or after 15 weeks, 0 days (last day for dose 1 is 14 weeks, 6 days). A dose 1 recorded after that is flagged. **In app** (`maximumAge`).
- **Too old to finish:** no dose after 8 months, 0 days. Missing doses after that are "no longer recommended". **In app** (`maximumAgeForFinalDose`).
- **Different series by brand:** Rotarix (RV1) is 2 doses; RotaTeq (RV5) is 3. If any dose was RotaTeq or unknown, the series is 3 doses. **In app**, partly: the app doesn't track brand, so it assumes 3 doses and the caregiver can record dose 3 as Not needed (pediatrician said so).

### Diphtheria, tetanus and pertussis (DTaP), under 7 years

| Dose | Recommended  | Overdue from | Minimum age | Minimum interval |
| ---- | ------------ | ------------ | ----------- | ---------------- |
| 1    | 2 months     | 3 months     | 6 weeks     | —                |
| 2    | 4 months     | 5 months     | —           | 4 weeks          |
| 3    | 6 months     | 7 months     | —           | 4 weeks          |
| 4    | 15–18 months | 19 months    | 12 months   | 6 months         |
| 5    | 4–6 years    | 7 years      | —           | 6 months         |

- **Catch-up through 6 years** as DTaP. **In app.**
- **Dose 4 early:** may be given from 12 months if at least 6 months after dose 3. **In app.**
- **Dose 4 given early by mistake:** counts if at least 4 months after dose 3. **In app** (`countsIfIntervalAtLeast`: flagged only under 4 months).
- **Dose 5 not needed** if dose 4 was given at 4 years or older and at least 6 months after dose 3. **In app** (`notNeededIf`).
- **From 7 years, catch-up switches to Td or Tdap.** See [Td/Tdap catch-up from 7 years](#tdtdap-catch-up-from-7-years).

### Haemophilus influenzae type b (Hib)

| Dose        | Recommended  | Overdue from | Minimum age | Minimum interval |
| ----------- | ------------ | ------------ | ----------- | ---------------- |
| 1           | 2 months     | 3 months     | 6 weeks     | —                |
| 2           | 4 months     | 5 months     | —           | 4 weeks          |
| 3           | 6 months     | 7 months     | —           | 4 weeks          |
| Booster (4) | 12–15 months | 16 months    | 12 months   | 8 weeks          |

- **Catch-up through 59 months.** Unvaccinated healthy children 60 months or older don't need it. **In app.**
- **Booster minimum age 12 months** (Table 2: "age 12 through 59 months, as final dose"). **In app:** one given before 12 months is flagged.
- **Different series by brand:** ActHIB, Hiberix, Pentacel and Vaxelis are 4 doses. PedvaxHIB is 3 doses (2, 4 months + booster), so dose 3 isn't given. Vaxelis isn't used for the booster. **Not modeled yet:** the app doesn't track brand. The caregiver can record dose 3 as Not needed.
- **Fewer doses when started late:**
  - Any dose at 15 months or older is the last one needed; a child 15–59 months who is behind needs only one more dose. **In app** (`finalDoseFromAge`).
  - Dose 1 at 7–11 months: dose 2 at least 4 weeks later, dose 3 (final) at 12–15 months or 8 weeks after dose 2, whichever is later. **In app** (`lateStart`).
  - Dose 1 at 12–14 months: dose 2 (final) at least 8 weeks later. **In app** (`lateStart`).
  - Dose 1 before 12 months and dose 2 before 15 months: dose 3 (final) at least 8 weeks after dose 2. **In app** (`finalFromAge` on dose 3: given at 12 months or older, or still missing once the child is 12 months with Hib history, dose 3 is the last one).
  - 2 doses of PedvaxHIB before 12 months: dose 3 (final) at 12–59 months, at least 8 weeks after dose 2. **Not modeled yet.**

### Pneumococcal conjugate (PCV15, PCV20)

| Dose | Recommended  | Overdue from | Minimum age | Minimum interval |
| ---- | ------------ | ------------ | ----------- | ---------------- |
| 1    | 2 months     | 3 months     | 6 weeks     | —                |
| 2    | 4 months     | 5 months     | —           | 4 weeks          |
| 3    | 6 months     | 7 months     | —           | 4 weeks          |
| 4    | 12–15 months | 16 months    | 12 months   | 8 weeks          |

- **Catch-up through 59 months** for healthy children. **In app.**
- **Dose 4 minimum age 12 months** (Table 2: "wait until at least 12 months old"). **In app.**
- **Fewer doses when started late:**
  - Any dose at 24 months or older is the last one needed; a healthy child 2–4 years with an incomplete series needs 1 dose. **In app** (`finalDoseFromAge`).
  - Dose 1 at 12–23 months: dose 2 (final) 8 weeks later. **In app** (`lateStart`).
  - A dose at 7–11 months: the next is 8 weeks later and not before 12 months. **Not modeled yet.**
- Healthy children who completed a series of PCV13 or PCV15 don't need PCV20. **Not modeled** (the app doesn't track product).

### Polio (IPV)

| Dose | Recommended | Overdue from | Minimum age | Minimum interval |
| ---- | ----------- | ------------ | ----------- | ---------------- |
| 1    | 2 months    | 3 months     | 6 weeks     | —                |
| 2    | 4 months    | 5 months     | —           | 4 weeks          |
| 3    | 6–18 months | 19 months    | —           | 4 weeks          |
| 4    | 4–6 years   | 7 years      | 4 years     | 6 months         |

- **Catch-up through 18 years.** **In app.**
- **Final dose** on or after 4 years and at least 6 months after the previous dose. **In app.**
- **Dose 4 not needed** if dose 3 was given at 4 years or older and at least 6 months after dose 2. **In app** (`notNeededIf`).
- **Dose 3 for a child 4 or older:** 6 months after dose 2 (as the final dose), not 4 weeks, and dose 4 isn't needed. **In app** (`finalFromAge` on dose 3).
- **4 or more doses before 4 years** (with a combination vaccine): a dose on or after 4 years is still needed. **In app** (`lastDoseFromAge`): dose 5, 6 months after dose 4 and not before 4 years, and dose 4 isn't flagged as too young.
- **Oral polio vaccine (OPV) from abroad:** only trivalent OPV given before April 1, 2016 counts. **Not modeled** (custom vaccines never change AAP dose states).

### Measles, mumps and rubella (MMR)

| Dose | Recommended  | Overdue from | Minimum age | Minimum interval |
| ---- | ------------ | ------------ | ----------- | ---------------- |
| 1    | 12–15 months | 16 months    | 12 months   | —                |
| 2    | 4–6 years    | 7 years      | —           | 4 weeks          |

- **Catch-up through 18 years:** 2 doses at least 4 weeks apart. **In app.**
- **A dose before 12 months doesn't count** toward the series; it's flagged as before the minimum age. **In app.**
- **MMRV (ProQuad)** may be used instead of MMR + varicella. With MMRV the minimum interval is 3 months, and MMRV isn't used after 12 years. **Not modeled** (the app doesn't track product).

### Varicella (chickenpox, VAR)

| Dose | Recommended  | Overdue from | Minimum age | Minimum interval |
| ---- | ------------ | ------------ | ----------- | ---------------- |
| 1    | 12–15 months | 16 months    | 12 months   | —                |
| 2    | 4–6 years    | 7 years      | —           | 3 months         |

- **Catch-up through 18 years** for children without evidence of immunity. **In app.**
- **Evidence of immunity** (e.g. chickenpox diagnosed or confirmed by a health care provider): the series isn't needed. **In app:** recording one dose as Not needed (pediatrician said so) covers the rest.
- **Dose 2 may be given 3 months after dose 1.** **In app.**
- **Dose 2 given early by mistake:** counts if at least 4 weeks after dose 1. **In app** (`countsIfIntervalAtLeast`).
- **Age 13 and older:** minimum interval is 4 weeks (routine 4–8 weeks). **In app** (`minimumIntervalFromAge`).

### Hepatitis A (HepA)

| Dose | Recommended  | Overdue from | Minimum age | Minimum interval |
| ---- | ------------ | ------------ | ----------- | ---------------- |
| 1    | 12–23 months | 24 months    | 12 months   | —                |
| 2    | 18–23 months | 24 months    | —           | 6 months         |

- **AAP:** 2 doses at 12–23 months, at least 6 months apart. The split into a dose 1 window (12–23 months) and a dose 2 window (18–23 months) is an **App rule.**
- **Catch-up through 18 years:** 2 doses at least 6 months apart; a child with 1 dose at 12 months or older gets dose 2 at least 6 months later. **In app.**

### Tetanus, diphtheria and pertussis booster (Tdap), 7 years and older

| Dose               | Recommended | Overdue from | Minimum age             |
| ------------------ | ----------- | ------------ | ----------------------- |
| Adolescent booster | 11–12 years | 13 years     | 7 years (catch-up only) |

- **Catch-up 13–18 years:** 1 dose if not received. **In app.**
- **Tdap given at 7–9 years** (as catch-up): counts toward Td/Tdap catch-up, and the 11–12 booster is still needed. **In app.** A Tdap at 7–9 beyond the catch-up shows as given, flagged "too young to count".
- **Tdap given at 10 years or older:** counts as the 11–12 booster, whether or not it was also a catch-up dose. **In app.** A Td doesn't (it has no pertussis).
- **DTaP given by mistake at 7 or older:** at 7–9 it counts toward catch-up and the 11–12 booster is still needed; at 10–18 it counts as the booster. **In app:** it counts as a DTaP dose given (one fewer catch-up dose), and at 10 or older the booster is Not needed.

### Td/Tdap catch-up from 7 years

Table 2 has a separate Td/Tdap row for 7–18 years: from 7, a child behind on DTaP isn't given DTaP. Catch-up doses are Tdap (preferably the first one) and then Td or Tdap. **In app** (`catchUpFor` on the Tdap series):

- **Fully vaccinated** = 5 valid DTaP doses, or 4 if dose 4 was given at 4 years or older.
- **Doses needed in all** (DTaP already given + catch-up): 4 if the first DTaP dose was before the 1st birthday, otherwise 3.
- **Spacing:** each catch-up dose 4 weeks after the previous one; the final one 6 months after. While a dose is due or overdue but not given, the next is spaced from today, so only the first missing dose is overdue.
- **DTaP from 7:** its missing doses read "Now given as Td or Tdap" (as many as the catch-up needs; the rest are Not needed). They stay on the list so DTaP history can still be entered.
- **On the Tdap series:** the catch-up doses come first, then the 11–12 booster. The chips read "Overdue · Tdap or Td" (or "From June 2027 · Tdap or Td" for a later one), Home's child card reads "Tdap or Td · Catch-up from 7 years", and the window reads "Catch-up from 7 years (Tdap or Td)". They're due for 1 month from their start, then overdue (or Not entered with no DTaP, Td or Tdap history).
- **Recording:** a caregiver records a Td (Td is in the vaccine catalog) or a Tdap, and the app works out which dose it is: Td and Tdap given at 7 or older fill the catch-up doses in date order, and the first Tdap at 10 or older is also the booster. A record's dose number doesn't matter. Other entries (Not sure, Delayed, Declined) apply to the missing doses in order. **App rule** for that last part.

### Human papillomavirus (HPV)

| Dose | Recommended              | Overdue from           | Minimum age | Minimum interval |
| ---- | ------------------------ | ---------------------- | ----------- | ---------------- |
| 1    | 9–12 years               | 13 years               | 9 years     | —                |
| 2    | 6–12 months after dose 1 | 13 months after dose 1 | —           | 5 months         |

- **AAP recommends starting at 9–12 years.** **In app.**
- **Dose 2 is timed from dose 1**, not from the birth date. Until dose 1 is given, dose 2 is upcoming with no date. **In app.**
- **On the Timeline**, dose 2 sits under "9–12 years" with dose 1, like AAP's Table 1 (one "2-dose series" bar). Until dose 1 is recorded its row says "6–12 months after dose 1". This is placement only: the due date still counts from dose 1. Any dose timed from the previous one (HPV 3, IPV 5) sits in that dose's age group too. **App rule.**
- **Catch-up through 18 years.** **In app.**
- **Started at 15 or older:** 3 doses at 0, 1–2 and 6 months (minimum intervals: dose 1→2 4 weeks, dose 2→3 12 weeks, dose 1→3 5 months). **In app** (`lateStart`; dose 3 is in the data but only used then). Dose 3's window, 4–5 months after dose 2, is an **App rule.**
- A dose given too soon must be repeated. **In app** (flagged as given too soon).

### Meningococcal ACWY (MenACWY)

| Dose        | Recommended | Overdue from | Minimum age | Minimum interval |
| ----------- | ----------- | ------------ | ----------- | ---------------- |
| 1           | 11–12 years | 13 years     | 6 weeks     | —                |
| Booster (2) | 16 years    | 17 years     | —           | 8 weeks          |

- **Catch-up through 18 years:** at 13–15, 1 dose now and the booster at 16–18; at 16–18, 1 dose. **In app.**
- **Booster not needed** if dose 1 was given at 16 or older. **In app** (`notNeededIf`).
- **A dose given before 10 years** (e.g. for travel) to a healthy child doesn't replace the adolescent doses: they still need dose 1 at 11–12 and dose 2 at 16. **In app** (`countsFromAge`): the early dose shows as given, flagged "too young to count", and the two adolescent doses follow as doses 2 and 3.

---

## 3. Seasonal vaccines

### Influenza (flu)

- **Every year from 6 months.** Never overdue. **In app.**
- **Season:** the app treats August through May as flu season ("Due this season"), and June–July as "Next season". **App rule:** AAP gives no months.
- **A dose received since the season started** (August 1) shows as received. **In app.**
- **Two doses for young children:** ages 6 months–8 years with fewer than 2 flu doses before July 1 (or unknown history) need 2 doses this season, at least 4 weeks apart. Dose 2 is still given if the child turns 9 in between. **In app** (`twoDoses`): "Due this season · 2 doses", then "Dose 2 from {month}" until 4 weeks have passed, then "Dose 2 of 2 due". No flu doses recorded counts as unknown history.
- Everyone else: 1 dose. **In app.**

### COVID-19

- **Ages 6–23 months:** 1 or more doses of the 2026–2027 vaccine. **In app** (shown as due).
- **Never vaccinated, 6–23 months:** 2 doses (Spikevax) 4–8 weeks apart. **In app** (`twoDoses`), shown like flu's. No COVID-19 doses recorded before this vaccine year counts as never vaccinated (**App rule**, needs clinical review).
- **Ages 2–18:** for children at high risk, and for any child whose parent wants it. **In app:** "Talk with your pediatrician".
- **Season:** AAP gives COVID-19 no season. **In app:** it's due any month. Its year runs August through July, so a dose since August 1 counts as this year's (the August start is an **App rule**).

---

## 4. Conditional vaccines

These are never due or overdue in the app. **In app.**

| Vaccine                                | AAP                                                                                                                                                               | App shows                                       |
| -------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------- |
| RSV antibody (nirsevimab, clesrovimab) | 1 dose in the first RSV season for infants under 8 months, depending on the pregnant parent's RSV vaccine; a second-season dose at 8–19 months for some children. | "Talk with your pediatrician" through 19 months |
| Meningococcal B (MenB)                 | Ages 16–18 by shared decision with the pediatrician (2 doses, same brand, at least 6 months apart).                                                               | "Talk with your pediatrician" from 16 years     |
| Mpox                                   | Age 18 for some adolescents (2 doses, 28 days apart).                                                                                                             | Nothing unless a dose is recorded               |

- **Mpox** is in the vaccine catalog, so it can be found in search and recorded. **In app.**
- **Dengue** is on the AAP 2026 schedule (Table 1, 9–16 years) but is **not in the app**: US distribution of the only vaccine (Dengvaxia) stopped in September 2025 and the last doses expired in September 2026, so US children can't get it. **Differs** (decided with the team, Dec 2026). Add it back if a dengue vaccine becomes available in the US again.

---

## 5. Summary of gaps

### The app differs from AAP

- **Dengue** is left out of the app (the vaccine is no longer available in the US; see section 4).

The earlier differences (Hib and PCV minimum ages, varicella and DTaP spacing, the COVID-19 season, mpox in the catalog) are in the app now.

### AAP rules not modeled yet

These need to know which brand or product was given, and the app doesn't ask (SPEC.md §6.4b: no combination product picker):

6. Hib: PedvaxHIB's 3-dose series (2 doses before 12 months, then the final dose).
14. HepB: 4 doses with a combination vaccine.
15. Combination vaccines counting toward several vaccines.

Also not modeled: PCV at 12–23 months when the earlier doses were before 12 months, and the next dose after one at 7–11 months; HepB's 2-dose adolescent schedule; MMRV spacing.

### App rules that need clinical review

16. A dose at a single age is overdue 1 month after that age.
17. HepA dose 1 and dose 2 windows.
18. Flu season months (August–May).
18a. Which vaccines go with checkups and which with seasonal vaccination visits (`appointmentTypes`).
18b. Flu and COVID-19: no earlier doses recorded counts as none, so a young child is shown as needing 2.
18c. COVID-19's vaccine year starts August 1.
18d. HPV dose 3 (started at 15 or older) is due 4–5 months after dose 2, overdue from 6.
18e. Td/Tdap catch-up: while a catch-up dose is due or overdue but not given, the next one is spaced from today, so its date moves later until that dose is recorded.
