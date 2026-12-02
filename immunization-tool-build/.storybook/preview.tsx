import type { Preview } from '@storybook/nextjs-vite';
import { NextIntlClientProvider } from 'next-intl';
import { messages } from '../lib/i18n';
import '../app/globals.css';

// The app's own styles and translations; English or Spanish from the toolbar; phone width (375px) by default.
const preview: Preview = {
  globalTypes: {
    locale: {
      description: 'Language',
      toolbar: {
        title: 'Language',
        icon: 'globe',
        items: [
          { value: 'en', title: 'English' },
          { value: 'es', title: 'Español' },
        ],
        dynamicTitle: true,
      },
    },
  },
  initialGlobals: { locale: 'en', viewport: { value: 'phone', isRotated: false } },
  parameters: {
    // The app uses the App Router (next/navigation): mock it, not the Pages Router.
    nextjs: { appDirectory: true },
    layout: 'padded',
    viewport: {
      options: {
        phone: { name: 'Phone (375)', styles: { width: '375px', height: '812px' }, type: 'mobile' },
        tablet: { name: 'Tablet (768)', styles: { width: '768px', height: '1024px' }, type: 'tablet' },
        desktop: { name: 'Desktop (1280)', styles: { width: '1280px', height: '800px' }, type: 'desktop' },
      },
    },
    controls: { expanded: true },
    options: {
      storySort: { order: ['Introduction', 'Foundations', 'Atoms', 'Molecules', 'Organisms', 'Templates'] },
    },
    a11y: { test: 'error' },
  },
  decorators: [
    (Story, { globals }) => {
      const locale = (globals.locale ?? 'en') as 'en' | 'es';
      return (
        <NextIntlClientProvider locale={locale} messages={messages[locale]} timeZone="UTC">
          <Story />
        </NextIntlClientProvider>
      );
    },
  ],
};
export default preview;
