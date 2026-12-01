import { defineConfig } from 'astro/config';

// Static output for Cloudflare Pages. Public variables (PUBLIC_*) come from the repo-root .env.
export default defineConfig({
  output: 'static',
  site: process.env.SITE_ORIGIN?.trim() ? process.env.SITE_ORIGIN : 'http://localhost:4321',
  trailingSlash: 'never',
  devToolbar: { enabled: false },
  build: { format: 'file', inlineStylesheets: 'always' },
  vite: { envDir: '../..' },
});
