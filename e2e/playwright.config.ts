import { defineConfig, devices } from '@playwright/test';

// Local Windows runs use the installed Microsoft Edge (no browser download); elsewhere Playwright's Chromium.
const channel = process.platform === 'win32' ? 'msedge' : undefined;
const mobile = { isMobile: true, hasTouch: true, deviceScaleFactor: 2, channel };

export default defineConfig({
    testDir: './tests',
    outputDir: './test-results',
    reporter: [['list']],
    timeout: 90_000,
    fullyParallel: false,
    workers: 1,
    use: { trace: 'retain-on-failure' },
    projects: [
        { name: 'game-360x640', testMatch: /game-regression/, use: { ...mobile, viewport: { width: 360, height: 640 } } },
        { name: 'game-390x844', testMatch: /game-regression/, use: { ...mobile, viewport: { width: 390, height: 844 } } },
        { name: 'game-844x390', testMatch: /game-regression/, use: { ...mobile, viewport: { width: 844, height: 390 } } },
        { name: 'game-desktop', testMatch: /game-regression/, use: { ...devices['Desktop Edge'], channel, viewport: { width: 1366, height: 768 } } },
        // Admin projects never record traces: traces would contain typed passwords.
        { name: 'admin-desktop', testMatch: /admin-foundation/, use: { channel, trace: 'off', viewport: { width: 1366, height: 820 }, baseURL: process.env.ADMIN_BASE_URL ?? 'http://127.0.0.1:8000' } },
        { name: 'admin-review', testMatch: /admin-review/, use: { channel, trace: 'off', viewport: { width: 1440, height: 900 }, baseURL: process.env.ADMIN_BASE_URL ?? 'http://127.0.0.1:8000' } },
    ],
    webServer: {
        command: 'node serve-game.mjs',
        url: 'http://127.0.0.1:8765/',
        reuseExistingServer: true,
    },
});
