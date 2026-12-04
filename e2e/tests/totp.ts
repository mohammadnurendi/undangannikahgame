import { createHmac } from 'node:crypto';

// Test-only RFC 6238 code generator (HMAC from node:crypto) so E2E can complete real 2FA enrolment.
function base32(secret: string): Buffer {
    const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
    let bits = '';
    for (const c of secret.replace(/=+$/, '').toUpperCase()) bits += alphabet.indexOf(c).toString(2).padStart(5, '0');
    return Buffer.from(bits.match(/.{8}/g)!.map((b) => parseInt(b, 2)));
}

export function totp(secret: string, at = Date.now()): string {
    const counter = Buffer.alloc(8);
    counter.writeBigUInt64BE(BigInt(Math.floor(at / 30000)));
    const hmac = createHmac('sha1', base32(secret)).update(counter).digest();
    const offset = hmac[hmac.length - 1] & 0xf;
    return ((hmac.readUInt32BE(offset) & 0x7fffffff) % 1_000_000).toString().padStart(6, '0');
}

/** Waits for the next 30 s step so a code is never reused (the server rejects replays). */
export async function freshTotp(secret: string, used: Set<string>): Promise<string> {
    let code = totp(secret);
    while (used.has(code)) {
        await new Promise((r) => setTimeout(r, 1000));
        code = totp(secret);
    }
    used.add(code);
    return code;
}
