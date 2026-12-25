// @ts-check
// Еженедельный прогон здоровья сайта. Обычный CI его не запускает: у него свой testDir.
//   npx playwright test -c tests/health/health.config.js
// По умолчанию цель - тестовый сайт (на боевом стоит проверка «не бот», туда ходим
// только настоящим браузером, см. SCENARIOS.md, часть В).
import { defineConfig, devices } from '@playwright/test'

export default defineConfig({
  testDir: '.',
  testMatch: '*.spec.js',
  outputDir: '../../test-results/health',
  fullyParallel: true,
  // Две вкладки разом: тестовая база D1 отвечает «перегружена», если бить в неё пачкой.
  workers: 2,
  retries: 1,
  timeout: 90_000,
  expect: { timeout: 20_000 },
  reporter: [['list'], ['json', { outputFile: '../../test-results/health-report.json' }]],
  use: {
    baseURL: process.env.HEALTH_BASE_URL || 'https://develop.restaurantsecret-web.pages.dev',
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure'
  },
  projects: [
    { name: 'computer', use: { ...devices['Desktop Chrome'], viewport: { width: 1366, height: 800 } } },
    // Профиль телефона на Chromium: WebKit не ставим, чтобы не держать второй браузер на диске.
    { name: 'phone', use: { ...devices['Pixel 7'] } }
  ]
})
