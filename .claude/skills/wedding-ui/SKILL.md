---
name: wedding-ui
description: Design and implement polished game dialogs (vanilla) and the React/Inertia/Tailwind/shadcn admin dashboard.
---

# wedding-ui

Read DESIGN.md and current tokens. Public game keeps its own vanilla HTML/CSS wood/parchment/chibi style — no React, Tailwind or dashboard code in the game. Dashboard: official Laravel React starter kit (Inertia pages in `backend/resources/js/pages`, layouts, shadcn/ui components, Tailwind tokens, Recharts for charts), neutral modern professional with subtle warm accent, light/dark/system without flash. Build accessible real actions with semantic labels, empty/loading/error/success states, confirmation for risky actions, mobile/tablet/desktop layouts, consistent spacing and type, no invented metrics; unbuilt menu items disabled with their phase label. Keyboard, touch and focus handling, server-side filters/sort/pagination. Use the actual backend data via Inertia props or API; isolate test fixtures. Run `npm run types`/lint/build. Capture screenshots at 360/390px and desktop, inspect clipping, contrast and hierarchy. Check no dead controls, dark mode and reduced motion. Avoid unnecessary animations and huge bundles.
