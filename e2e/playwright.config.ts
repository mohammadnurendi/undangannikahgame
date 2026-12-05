import { defineConfig, devices } from '@playwright/test';

// Local Windows runs use the installed Microsoft Edge (no browser download); elsewhere Playwright's Chromium.
const channel = process.platform === 'win32' ? 'msedge' : undefined;
const mobile = { isMobile: true, hasTouch: true, deviceScaleFactor: 2, channel };
// Game, guest API and dashboard share one origin (Docker app, docker/dev/game-router.php), as in production.
const baseURL = process.env.APP_BASE_URL ?? 'http://127.0.0.1:8000';
// Chromium's built-in fake camera/microphone (test pattern + beep): real MediaRecorder output, no real person.
const fakeMedia = {
    launchOptions: { args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] },
    permissions: ['camera', 'microphone'],
};

export default defineConfig({
    testDir: './tests',
    outputDir: './test-results',
    reporter: [['list']],
    timeout: 90_000,
    fullyParallel: false,
    workers: 1,
    use: { trace: 'retain-on-failure' },
    globalTeardown: './support/teardown.ts',
    projects: [
        { name: 'game-360x640', testMatch: /game-regression/, use: { ...mobile, baseURL, viewport: { width: 360, height: 640 } } },
        { name: 'game-390x844', testMatch: /game-regression/, use: { ...mobile, baseURL, viewport: { width: 390, height: 844 } } },
        { name: 'game-844x390', testMatch: /game-regression/, use: { ...mobile, baseURL, viewport: { width: 844, height: 390 } } },
        { name: 'game-desktop', testMatch: /game-regression/, use: { ...devices['Desktop Edge'], channel, baseURL, viewport: { width: 1366, height: 768 } } },
        { name: 'game-integration-desktop', testMatch: /game-integration/, use: { ...devices['Desktop Edge'], channel, baseURL, viewport: { width: 1366, height: 768 } } },
        { name: 'game-integration-360', testMatch: /game-integration/, use: { ...mobile, baseURL, viewport: { width: 360, height: 640 } } },
        { name: 'game-memories-desktop', testMatch: /game-memories/, use: { ...devices['Desktop Edge'], channel, baseURL, viewport: { width: 1366, height: 768 }, ...fakeMedia } },
        { name: 'game-memories-390', testMatch: /game-memories/, use: { ...mobile, baseURL, viewport: { width: 390, height: 844 }, ...fakeMedia } },
        { name: 'game-memories-844', testMatch: /game-memories/, use: { ...mobile, baseURL, viewport: { width: 844, height: 390 }, ...fakeMedia } },
        { name: 'game-gift-desktop', testMatch: /game-gift/, use: { ...devices['Desktop Edge'], channel, baseURL, viewport: { width: 1366, height: 768 } } },
        { name: 'game-gift-360', testMatch: /game-gift/, use: { ...mobile, baseURL, viewport: { width: 360, height: 640 } } },
        { name: 'game61-desktop', testMatch: /game-phase61/, use: { ...devices['Desktop Edge'], channel, baseURL, viewport: { width: 1366, height: 768 } } },
        { name: 'game61-360', testMatch: /game-phase61/, use: { ...mobile, baseURL, viewport: { width: 360, height: 640 } } },
        { name: 'game61-844', testMatch: /game-phase61/, use: { ...mobile, baseURL, viewport: { width: 844, height: 390 } } },
        { name: 'game-media-desktop', testMatch: /game-media/, use: { ...devices['Desktop Edge'], channel, baseURL, viewport: { width: 1366, height: 768 }, ...fakeMedia } },
        { name: 'content-desktop', testMatch: /game-content/, use: { ...devices['Desktop Edge'], channel, baseURL, viewport: { width: 1366, height: 768 } } },
        { name: 'admin-memories', testMatch: /admin-memories/, use: { channel, trace: 'off', baseURL, viewport: { width: 1440, height: 900 } } },
        { name: 'game-size', testMatch: /game-size/, use: { ...devices['Desktop Edge'], channel, viewport: { width: 1366, height: 768 } } },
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
