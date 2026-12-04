---
name: wedding-game
description: Integrate existing Canvas game with backend while preserving scenes and station sequence.
---

# wedding-game

Read active code and PRODUCT.md. Keep original Canvas engine/art/sprites, gamelan, film, greeting and six station IDs. Replace local-only authoritative state with server session/RSVP/progress; resume/switch profiles, replay only game run, guard sequential visits with assisted navigation. Gift and memories optional. Preserve existing controls, portrait and landscape, touch, keyboard and skip film. Handle failures visibly and never claim saved before confirmation. Pause game for recording and hidden tab; verify restoring audio and state. Regression test every station, refresh and replay; no wholesale rewrite.

Integration map (Phase 3): `js/api.js` (fetch client: 12 s timeout, CSRF token in memory, `X-Guest-Profile` on `/me*`, retry only GET/idempotent/Idempotency-Key, max 3) → `js/tamu.js` (`WeddingGuest`: session boot, create/select profile, `visit()` queue per profile in localStorage, `onStatus` for the HUD pill, per-profile drafts with 24 h TTL) → `js/app.js` (title card states: status/picker/form; `beginGame`; station renderers). Engine hooks added: `WeddingGame.setProgress(ids)` and `init({resumeAt})`. Station IDs/order must match `App\Guest\GameProgress::STATIONS`. Test against `http://127.0.0.1:8000/` (same origin); wait for the "Wilujeng sumping" toast before tapping the journey map (taps during the entrance fade only walk, by original design).
