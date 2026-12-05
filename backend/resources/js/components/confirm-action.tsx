import { router } from '@inertiajs/react';
import type { ReactNode } from 'react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogClose,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogTitle,
    DialogTrigger,
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Spinner } from '@/components/ui/spinner';

type Props = {
    trigger: ReactNode;
    title: string;
    description: ReactNode;
    confirmLabel: string;
    action: {
        url: string;
        method: 'get' | 'post' | 'put' | 'patch' | 'delete';
    };
    destructive?: boolean;
    withReason?: boolean;
    reasonRequired?: boolean;
    data?: Record<string, string | number>;
};

/** Confirmation for sensitive actions. Success feedback comes only from the server (flash toast). */
export function ConfirmAction({
    trigger,
    title,
    description,
    confirmLabel,
    action,
    destructive = false,
    withReason = false,
    reasonRequired = false,
    data = {},
}: Props) {
    const [open, setOpen] = useState(false);
    const [reason, setReason] = useState('');
    const [processing, setProcessing] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const submit = () => {
        setProcessing(true);
        setError(null);
        router.visit(action.url, {
            method: action.method,
            data: {
                ...data,
                ...(withReason && reason.trim() !== ''
                    ? { reason: reason.trim() }
                    : {}),
            },
            preserveScroll: true,
            onSuccess: () => {
                setOpen(false);
                setReason('');
            },
            onError: (errors) =>
                setError(Object.values(errors)[0] ?? 'Aksi gagal. Coba lagi.'),
            onFinish: () => setProcessing(false),
        });
    };

    return (
        <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>{trigger}</DialogTrigger>
            <DialogContent>
                <DialogTitle>{title}</DialogTitle>
                <DialogDescription asChild>
                    <div className="space-y-2 text-sm text-muted-foreground">
                        {description}
                    </div>
                </DialogDescription>
                {withReason && (
                    <div className="grid gap-1.5">
                        <Label htmlFor="confirm-reason">
                            {reasonRequired
                                ? 'Alasan (wajib, tercatat di audit log)'
                                : 'Alasan (opsional, tercatat di audit log)'}
                        </Label>
                        <textarea
                            id="confirm-reason"
                            value={reason}
                            maxLength={200}
                            rows={2}
                            onChange={(e) => setReason(e.target.value)}
                            className="rounded-md border border-input bg-transparent px-3 py-2 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 dark:bg-input/30"
                        />
                    </div>
                )}
                {error && (
                    <p role="alert" className="text-sm text-destructive">
                        {error}
                    </p>
                )}
                <DialogFooter className="gap-2">
                    <DialogClose asChild>
                        <Button variant="secondary" disabled={processing}>
                            Batal
                        </Button>
                    </DialogClose>
                    <Button
                        variant={destructive ? 'destructive' : 'default'}
                        onClick={submit}
                        disabled={
                            processing ||
                            (reasonRequired && reason.trim().length < 5)
                        }
                    >
                        {processing && <Spinner />}
                        {confirmLabel}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
