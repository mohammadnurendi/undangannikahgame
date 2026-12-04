---
name: wedding-media
description: Build browser audio/video recording, resilient upload to Laravel private storage, authorized streaming and bulk ZIP via database queue.
---

# wedding-media

Read the media spec. Client (game, lazy-loaded): MediaRecorder with `isTypeSupported`; audio 10s/100000 bytes, video 5s/500000 bytes, 480p low bitrate. Auto-stop, preview, redo, actual size check, consent, permission and unsupported fallback; pause game/music, release tracks. Finished Blob + Idempotency-Key in IndexedDB with TTL, retry same payload, status lookup after uncertain responses. Server (Laravel): Form Request size/MIME guards, stream upload to a random temp path on the private disk (`storage/app/private`, never `storage:link`), reserve quota/disk in a transaction, run `ffprobe` through Symfony Process with an argument array and timeout to verify real container/codec/duration, then commit slot/version/idempotency atomically and move the file; keep the previous file until commit; failed attempts never consume quota; scheduler sweeps orphans. Optional FFmpeg fallback only as a bounded database-queue job, off by default. Playback via authorized controller with Range, `private, no-store`, nosniff. ZIP: streamed STORE response or a queue job with size/time/concurrency limits and sanitized unique filenames. Test oversize, corrupt, wrong MIME, refresh, retries, simultaneous submit, old file preserved, unauthorized read and disk limit.
