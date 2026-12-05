import { Play, X } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogTitle,
} from '@/components/ui/dialog';
import type { MemoryKind } from '@/lib/format';
import { formatSeconds } from '@/lib/format';

/**
 * Lazy media: nothing is requested until the admin presses play. The player then streams through the
 * authorized admin URL (Range requests), with preload="metadata" only.
 */
export function MemoryPreview({
    kind,
    src,
    title,
    durationMs,
    onPlay,
}: {
    kind: Exclude<MemoryKind, 'text'>;
    src: string;
    title: string;
    durationMs: number | null;
    onPlay?: () => void;
}) {
    const [open, setOpen] = useState(false);
    const label = `Putar ${kind === 'audio' ? 'voice note' : 'video'} dari ${title}`;

    if (kind === 'audio') {
        return open ? (
            <span className="flex w-full max-w-80 items-center gap-1">
                <audio
                    src={src}
                    controls
                    autoPlay
                    preload="metadata"
                    className="h-9 w-64 max-w-full min-w-0"
                    aria-label={label}
                />
                <Button
                    variant="ghost"
                    size="icon"
                    className="size-8 shrink-0"
                    onClick={() => setOpen(false)}
                    aria-label="Tutup pemutar"
                >
                    <X />
                </Button>
            </span>
        ) : (
            <Button
                variant="outline"
                size="sm"
                onClick={() => {
                    setOpen(true);
                    onPlay?.();
                }}
                aria-label={label}
            >
                <Play />
                Putar · {formatSeconds(durationMs)}
            </Button>
        );
    }

    return (
        <>
            <Button
                variant="outline"
                size="sm"
                onClick={() => {
                    setOpen(true);
                    onPlay?.();
                }}
                aria-label={label}
            >
                <Play />
                Putar · {formatSeconds(durationMs)}
            </Button>
            <Dialog open={open} onOpenChange={setOpen}>
                <DialogContent className="sm:max-w-xl">
                    <DialogTitle>Video dari {title}</DialogTitle>
                    <DialogDescription className="sr-only">
                        Pemutar video kenangan
                    </DialogDescription>
                    {open && (
                        <video
                            src={src}
                            controls
                            autoPlay
                            playsInline
                            preload="metadata"
                            className="aspect-[4/3] w-full rounded-md bg-black"
                        />
                    )}
                </DialogContent>
            </Dialog>
        </>
    );
}
