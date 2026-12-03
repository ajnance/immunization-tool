// Caregiver-entered appointments (checkup or seasonal vaccination), shared by the child page (2) and Visit Prep (5).
import type { Appointment, SetUpChild } from '@/lib/api/schemas';
import { compareISO, todayISO } from '@/lib/dates';

/** Appointments from today on, soonest first (checkups before seasonal visits on the same day). */
export function upcomingAppointments(child: Pick<SetUpChild, 'appointments'>, today = todayISO()): Appointment[] {
  return (child.appointments ?? []).filter((a) => compareISO(a.date, today) >= 0).sort((a, b) => compareISO(a.date, b.date) || a.type.localeCompare(b.type));
}
