import { defineConfig } from 'wxt';

// See https://wxt.dev/api/config.html
export default defineConfig({
  srcDir: 'src',
  modules: ['@wxt-dev/module-vue'],
  manifest: {
    permissions: ['storage'],
    host_permissions: [
      'https://api.frankfurter.dev/*',
      'https://open.er-api.com/*',
    ],
  },
});
