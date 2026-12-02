import type { StorybookConfig } from '@storybook/nextjs-vite';
import remarkGfm from 'remark-gfm';

// The design system: foundations → atoms → molecules → organisms → templates (components/design-system/).
const config: StorybookConfig = {
  stories: ['../components/design-system/**/*.mdx', '../components/design-system/**/*.stories.@(ts|tsx)'],
  addons: [
    // GitHub-flavored Markdown, so the tables on the Rules pages render.
    { name: '@storybook/addon-docs', options: { mdxPluginOptions: { mdxCompileOptions: { remarkPlugins: [remarkGfm] } } } },
    '@storybook/addon-a11y',
  ],
  framework: { name: '@storybook/nextjs-vite', options: {} },
  staticDirs: ['../public'],
  core: { disableTelemetry: true },
};
export default config;
