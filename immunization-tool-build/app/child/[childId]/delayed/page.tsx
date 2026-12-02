import { DelayedVaccinesScreen } from '@/components/child/DelayedVaccinesScreen';

// Rendered in the browser under the root layout's data boundary.
export const instant = false;

// Screen 2b · Delayed vaccines (not in SPEC.md) · /child/[childId]/delayed
export default function Screen_2b_Page({ params }: { params: Promise<{ childId: string }> }) {
  return <DelayedVaccinesScreen params={params} />;
}
