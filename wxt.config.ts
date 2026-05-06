import { defineConfig } from 'wxt';

// See https://wxt.dev/api/config.html
export default defineConfig({
  srcDir: 'src',
  modules: ['@wxt-dev/module-vue'],
  manifest: {
    name: '1688跨境价',
    permissions: ['storage'],
    host_permissions: [
      'https://api.frankfurter.dev/*',
      'https://open.er-api.com/*',
    ],
    icons: {
      '16': 'icon-16.svg',
      '48': 'icon-48.svg',
      '128': 'icon.svg',
    },
  },
});
