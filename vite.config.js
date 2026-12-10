import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';

const en = JSON.parse(readFileSync(new URL('./src/i18n/en.json', import.meta.url), 'utf8'));

// The page title comes from src/i18n/en.json, so it is right before any script runs.
const titleFromStrings = {
  name: 'psygnosis-title',
  transformIndexHtml(html) {
    return html.replace('%TITLE%', en.title.text);
  },
};

export default defineConfig({
  base: './',
  plugins: [titleFromStrings],
  // three.js alone is ~540 kB minified; warn only well past that.
  build: { chunkSizeWarningLimit: 800 },
});
