import { defineConfig } from '@playwright/test';
import { randomBytes } from 'node:crypto';
const baseURL = 'http://127.0.0.1:18781';
export default defineConfig({
    testDir: 'tests/e2e',
    workers: 3,
    projects: [
        { name: 'chromium', use: { browserName: 'chromium' } },
        ...(['firefox', 'webkit'] as const).map((browserName) => ({
            name: browserName,
            use: { browserName },
            testIgnore: /print.spec/,
            grepInvert: /gallery and editor at|100 rows|offline reopen/,
        })),
    ],
    timeout: 30000,
    use: { baseURL, viewport: { width: 1440, height: 900 }, actionTimeout: 5000 },
    webServer: {
        command: 'go run . serve --host 127.0.0.1 --port 18781',
        url: baseURL,
        env: {
            APP_KEY: 'base64:' + randomBytes(32).toString('base64'),
            APP_URL: baseURL,
            SESSION_DRIVER: 'memory',
            CACHE_STORE: 'memory',
            QUEUE_CONNECTION: 'sync',
            APP_ENV: 'testing',
        },
    },
});
