import { defineConfig } from 'astro/config';

export default defineConfig({
  output: 'static',
  build: { format: 'directory' },
  site: process.env.SITE_URL || 'https://ace-browser-rho.vercel.app',
});
