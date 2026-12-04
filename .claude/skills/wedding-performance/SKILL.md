---
name: wedding-performance
description: Measure and improve mobile game performance and Laravel/PHP-FPM/MariaDB resource usage.
---

# wedding-performance

Establish before/after measured transfer bytes, frame timing, memory, CPU, disk and p95 response. Game: public bundle never includes dashboard assets; lazy-load recorder/payment/gallery, WebP, adaptive DPR/particles, pause when hidden/recording, no aggressive polling, long-cache versioned static files, never CDN-cache private responses. Backend: OPcache, config/route/view cache in production, PHP-FPM `pm` sized from measured per-worker memory, MariaDB indexes checked with EXPLAIN and slow query log, avoid N+1 (eager loading, `preventLazyLoading` in dev), paginate, database cache for published content, queue heavy work. Profile 360px portrait/landscape and real low/mid-range devices when possible. Load test isolated staging with 2k synthetic profiles, staged concurrency, mixed reads/writes/uploads/ZIP; check lock waits/deadlocks, rate limiting, memory, disk and other sites' headroom. Do not equate total guest count with concurrency. Document actual hardware and limits; avoid unverified guarantees.
