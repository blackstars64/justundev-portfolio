// =============================================================================
// playwright.config.ts — le test de fumée (fiche PF-2)
// =============================================================================
// Sert le build de production (`next build` d'abord) sur un port à part, avec une
// base libSQL en fichier jetable et SANS aucun secret : pas de clé Resend, pas de
// jeton Turso. Aucun mail ne peut partir, aucune base réelle n'est touchée.
//
// Navigateur : Chromium seul. En CI, celui de Playwright (`npx playwright install
// --with-deps chromium`) ; en local, PLAYWRIGHT_CHROMIUM peut nommer celui de la
// machine (ex. /usr/bin/chromium) pour ne rien télécharger.

import { defineConfig, devices } from '@playwright/test';

const PORT = 3100;

export default defineConfig({
  testDir: './tests',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: 0,
  reporter: process.env.CI ? 'list' : 'line',
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    trace: 'off',
  },
  projects: [
    {
      name: 'chromium',
      use: {
        ...devices['Desktop Chrome'],
        launchOptions: process.env.PLAYWRIGHT_CHROMIUM
          ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM }
          : {},
      },
    },
  ],
  webServer: {
    command: `npx next start -p ${PORT} -H 127.0.0.1`,
    url: `http://127.0.0.1:${PORT}`,
    reuseExistingServer: false,
    timeout: 60_000,
    env: {
      TURSO_DATABASE_URL: 'file:.ci/fumee.db',
      RESEND_API_KEY: '',
      TURSO_AUTH_TOKEN: '',
      ADMIN_SECRET: '',
      CONTACT_TO_EMAIL: '',
    },
  },
});
