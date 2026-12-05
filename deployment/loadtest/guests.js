// k6 load test: one iteration = one new guest walking the whole invitation (no media uploads, no payments).
// Run ONLY against an isolated stack (never production):
//   docker run --rm -i --network jalan-berdua-loadtest_front -e BASE_URL=http://web:8080 -e VUS=50 -e ITERATIONS=2000 \
//     grafana/k6:1.0.0 run - < deployment/loadtest/guests.js
// Each guest gets its own client IP (CF-Connecting-IP, trusted only from the proxy network) so per-IP limits
// behave as with real visitors. Turnstile must use Cloudflare's testing keys on that stack.
import http from 'k6/http';
import { check, fail, sleep } from 'k6';
import exec from 'k6/execution';

const BASE = __ENV.BASE_URL || 'http://web:8080';
export const options = {
    scenarios: {
        guests: { executor: 'shared-iterations', vus: Number(__ENV.VUS || 10), iterations: Number(__ENV.ITERATIONS || 100), maxDuration: '30m' },
    },
    thresholds: {
        http_req_failed: ['rate<0.01'],
        'http_req_duration{kind:api}': ['p(95)<500'],
        'http_req_duration{kind:static}': ['p(95)<200'],
    },
    summaryTrendStats: ['avg', 'p(50)', 'p(95)', 'p(99)', 'max'],
};

const think = () => sleep(0.3 + Math.random() * 1.2);
const key = () => `lt${exec.vu.idInTest}x${exec.scenario.iterationInTest}x${Math.floor(Math.random() * 1e9)}`.slice(0, 64);

export default function () {
    const n = exec.scenario.iterationInTest;
    const ip = `10.${(n >> 16) & 255}.${(n >> 8) & 255}.${n & 255}`;
    http.cookieJar().clear(BASE);
    const base = { 'CF-Connecting-IP': ip, Origin: BASE, Accept: 'application/json' };
    const json = (extra) => ({ headers: { ...base, 'Content-Type': 'application/json', ...extra }, tags: { kind: 'api' } });

    for (const path of ['/', '/api/v1/content/published.js', '/js/app.js', '/js/engine/game.js']) {
        check(http.get(BASE + path, { headers: base, tags: { kind: path.startsWith('/api') ? 'api' : 'static' } }), { [`GET ${path}`]: (r) => r.status === 200 });
    }
    const session = http.post(`${BASE}/api/v1/session`, null, json({}));
    if (!check(session, { session: (r) => r.status === 200 || r.status === 201 })) fail(`session ${session.status}`);
    const csrf = session.json('data.csrfToken');
    think();

    const profile = http.post(`${BASE}/api/v1/profiles`, JSON.stringify({ displayName: `Tamu Uji ${n}`, avatar: n % 2 ? 'male' : 'female' }),
        json({ 'X-CSRF-Token': csrf, 'Idempotency-Key': key(), 'X-Turnstile-Token': 'XXXX.DUMMY.TOKEN.XXXX' }));
    if (!check(profile, { profile: (r) => r.status === 201 })) fail(`profile ${profile.status} ${profile.body}`);
    const id = profile.json('data.id');
    check(http.post(`${BASE}/api/v1/profiles/${id}/select`, null, json({ 'X-CSRF-Token': csrf })), { select: (r) => r.status === 200 });
    const me = json({ 'X-CSRF-Token': csrf, 'X-Guest-Profile': id });
    const run = http.get(`${BASE}/api/v1/me/progress`, me).json('data.run');
    think();

    check(http.put(`${BASE}/api/v1/me/rsvp`, JSON.stringify({ name: `Tamu Uji ${n}`, status: 'attending', partySize: 2 }),
        json({ 'X-CSRF-Token': csrf, 'X-Guest-Profile': id, 'Idempotency-Key': key() })), { rsvp: (r) => r.status === 200 || r.status === 201 });
    for (const station of ['rsvp', 'gallery', 'event', 'gift', 'wishes', 'couple']) {
        if (station === 'wishes') {
            check(http.put(`${BASE}/api/v1/me/memories/text`, JSON.stringify({ text: `Selamat menempuh hidup baru dari tamu uji ${n}.`, consent: true }),
                json({ 'X-CSRF-Token': csrf, 'X-Guest-Profile': id, 'Idempotency-Key': key() })), { memory: (r) => r.status === 200 || r.status === 201 });
        }
        const visit = http.post(`${BASE}/api/v1/me/progress/visit`, JSON.stringify({ station, run }), me);
        check(visit, { [`visit ${station}`]: (r) => r.status === 200 });
        think();
    }
    check(http.get(`${BASE}/api/v1/me`, me), { me: (r) => r.status === 200 });
}
