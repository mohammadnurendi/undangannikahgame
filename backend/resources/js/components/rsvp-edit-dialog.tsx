import { Form } from '@inertiajs/react';
import type { ReactNode } from 'react';
import { useState } from 'react';
import InputError from '@/components/input-error';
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
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { NativeSelect } from '@/components/ui/native-select';
import { Spinner } from '@/components/ui/spinner';
import type { RsvpStatus } from '@/lib/labels';
import { RSVP_LABELS } from '@/lib/labels';
import { update } from '@/routes/guests/rsvp';

type Props = {
    trigger: ReactNode;
    profileId: string;
    defaults: { name: string; status: RsvpStatus; partySize: number };
    maxPartySize: number;
};

/** Admin create/edit of an RSVP. Same server rules as the game; every change is audited. */
export function RsvpEditDialog({
    trigger,
    profileId,
    defaults,
    maxPartySize,
}: Props) {
    const [open, setOpen] = useState(false);
    const [status, setStatus] = useState<RsvpStatus>(defaults.status);

    return (
        <Dialog
            open={open}
            onOpenChange={(next) => {
                setOpen(next);
                setStatus(defaults.status);
            }}
        >
            <DialogTrigger asChild>{trigger}</DialogTrigger>
            <DialogContent>
                <DialogTitle>Ubah RSVP</DialogTitle>
                <DialogDescription>
                    Perubahan oleh admin tercatat di riwayat RSVP dan audit log.
                    Profil tamu dan data lain tidak berubah.
                </DialogDescription>
                <Form
                    {...update.form(profileId)}
                    options={{ preserveScroll: true }}
                    onSuccess={() => setOpen(false)}
                    className="grid gap-4"
                >
                    {({ errors, processing }) => (
                        <>
                            <div className="grid gap-1.5">
                                <Label htmlFor="rsvp-name">Nama di RSVP</Label>
                                <Input
                                    id="rsvp-name"
                                    name="name"
                                    defaultValue={defaults.name}
                                    maxLength={60}
                                    required
                                />
                                <InputError message={errors.name} />
                            </div>
                            <div className="grid gap-4 sm:grid-cols-2">
                                <div className="grid gap-1.5">
                                    <Label htmlFor="rsvp-status">
                                        Status kehadiran
                                    </Label>
                                    <NativeSelect
                                        id="rsvp-status"
                                        name="status"
                                        value={status}
                                        onChange={(e) =>
                                            setStatus(
                                                e.target.value as RsvpStatus,
                                            )
                                        }
                                    >
                                        {(
                                            Object.keys(
                                                RSVP_LABELS,
                                            ) as RsvpStatus[]
                                        ).map((s) => (
                                            <option key={s} value={s}>
                                                {RSVP_LABELS[s]}
                                            </option>
                                        ))}
                                    </NativeSelect>
                                    <InputError message={errors.status} />
                                </div>
                                <div className="grid gap-1.5">
                                    <Label htmlFor="rsvp-party">
                                        Jumlah orang (maks. {maxPartySize})
                                    </Label>
                                    <Input
                                        id="rsvp-party"
                                        name="partySize"
                                        type="number"
                                        min={1}
                                        max={maxPartySize}
                                        defaultValue={Math.max(
                                            1,
                                            Math.min(
                                                defaults.partySize || 1,
                                                maxPartySize,
                                            ),
                                        )}
                                        disabled={status === 'not_attending'}
                                        aria-describedby="rsvp-party-hint"
                                    />
                                    <p
                                        id="rsvp-party-hint"
                                        className="text-xs text-muted-foreground"
                                    >
                                        {status === 'not_attending'
                                            ? 'Tidak hadir selalu dihitung 0 orang.'
                                            : 'Termasuk orang yang mengisi.'}
                                    </p>
                                    <InputError message={errors.partySize} />
                                </div>
                            </div>
                            <DialogFooter className="gap-2">
                                <DialogClose asChild>
                                    <Button type="button" variant="secondary">
                                        Batal
                                    </Button>
                                </DialogClose>
                                <Button type="submit" disabled={processing}>
                                    {processing && <Spinner />}
                                    Simpan RSVP
                                </Button>
                            </DialogFooter>
                        </>
                    )}
                </Form>
            </DialogContent>
        </Dialog>
    );
}
