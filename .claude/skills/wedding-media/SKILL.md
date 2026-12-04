---
name: wedding-media
description: Build browser audio/video recording, resilient upload, private playback and bulk ZIP.
---

# wedding-media

Read media spec. Use supported MediaRecorder types via isTypeSupported; audio 10s/100000 bytes, video 5s/500000 bytes, target 480p low bitrate. Auto-stop, preview, redo, actual size check, permission and unsupported fallback; pause game/music, release tracks. Save finished Blob and idempotency key in IndexedDB with TTL and privacy, retry same payload, status lookup after uncertain responses. Server stream bounded temp, validate real file/duration/codec using isolated ffprobe; transactional quota/replacement, cleanup. No synchronous heavy encoding. Private range playback and ZIP STORE streaming with bounded concurrency and filenames, no public CDN. Test oversize, corrupt, refresh, retries, simultaneous submit, old file preserved, unauthorized read and disk limit.
