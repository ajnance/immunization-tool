import { ReminderSetupScreen } from '@/components/onboarding/ReminderSetupScreen';

// Rendered in the browser under the root layout's data boundary.
export const instant = false;

// Screen 8a · Notification settings · /settings/notifications (reminders per child; same form as 1d)
export default function Screen_8a_Page() {
  return <ReminderSetupScreen mode="settings" />;
}
