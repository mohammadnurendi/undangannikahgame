import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';

const repoRoot = resolve(import.meta.dirname, '../..');
const quote = (arg: string) => `'${arg.replace(/'/g, `'\\''`)}'`;

/**
 * Runs a command in the app container: the local Docker dev stack by default, or — when E2E_SSH_HOST and
 * E2E_REMOTE_COMPOSE are set — an isolated QA/loadtest stack over SSH. Never staging or production.
 */
export function inApp(args: string[]): Buffer {
    const host = process.env.E2E_SSH_HOST;
    const compose = process.env.E2E_REMOTE_COMPOSE;
    const container = process.env.E2E_APP_CONTAINER; // Playwright running on the QA host itself
    if (container) {
        if (!/^jalan-berdua-(qa|loadtest)-app-1$/.test(container)) throw new Error('E2E_APP_CONTAINER must be the qa or loadtest app');
        return execFileSync('docker', ['exec', '-i', '-e', 'XDG_CONFIG_HOME=/tmp', '-e', 'XDG_RUNTIME_DIR=/tmp', container, ...args], { stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 64 << 20 });
    }
    if (!host || !compose) {
        return execFileSync('docker', ['compose', 'exec', '-T', 'app', ...args], { cwd: repoRoot, stdio: ['ignore', 'pipe', 'pipe'] });
    }
    if (!/\bSTAGE=(qa|loadtest)\b/.test(compose)) throw new Error('E2E_REMOTE_COMPOSE must target STAGE=qa or STAGE=loadtest');

    // The production image's home is read-only; psysh (tinker) needs a writable config/runtime dir.
    const env = '-e XDG_CONFIG_HOME=/tmp -e XDG_DATA_HOME=/tmp -e XDG_RUNTIME_DIR=/tmp';
    // Sent on stdin: Windows argv parsing would strip the backslashes in PHP class names.
    const command = `${compose} exec -T ${env} app ${args.map(quote).join(' ')} </dev/null\n`;
    return execFileSync('ssh', ['-o', 'BatchMode=yes', host, 'sh -s'], { input: command, stdio: ['pipe', 'pipe', 'pipe'] });
}
