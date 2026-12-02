// Storybook only: the sample children (data/fixtures, seeded for today) and their computed schedules, so organism
// stories show real states. Never imported by the app.
import { seedDb } from '@/mocks/db';
import { schedule } from '@/lib/data';
import { todayISO } from '@/lib/dates';
import { computeChildSchedule, type ChildSchedule } from '@/lib/schedule';

const today = todayISO();
const db = seedDb(today);
const family = db.accounts.find((a) => a.key === 'demo-family')!;

export const sampleChildren = db.children.filter((c) => c.accountId === family.id);

export function sampleChild(name: string) {
  const child = sampleChildren.find((c) => c.name === name)!;
  const sched: ChildSchedule = computeChildSchedule({
    child: { dateOfBirth: child.dateOfBirth!, createdAt: child.createdAt },
    doses: db.doses.filter((d) => d.childId === child.id),
    exemptions: db.exemptions.filter((e) => e.childId === child.id),
    customVaccines: db.customVaccines.filter((c) => c.childId === child.id),
    schedule,
    today,
  });
  return { child, schedule: sched };
}
