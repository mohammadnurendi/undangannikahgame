import { Form, Head } from '@inertiajs/react';
import { Info } from 'lucide-react';
import { useState } from 'react';
import InputError from '@/components/input-error';
import { PageHeader } from '@/components/page-header';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Spinner } from '@/components/ui/spinner';
import { numberFormat } from '@/lib/format';
import { edit, update } from '@/routes/wedding-settings';

type Settings = {
    'guest.max_profiles': number;
    'rsvp.max_party_size': number;
    'rsvp.enabled': boolean;
    'event.expected_guests': number;
};
type Props = {
    settings: Settings;
    limits: Record<string, { min: number; max: number }>;
    impact: {
        partySizes: Record<string, number>;
        profilesPerSession: Record<string, number>;
    };
};

function countAbove(
    distribution: Record<string, number>,
    limit: number,
    inclusive = false,
): number {
    return Object.entries(distribution).reduce(
        (sum, [size, n]) =>
            (inclusive ? Number(size) >= limit : Number(size) > limit)
                ? sum + n
                : sum,
        0,
    );
}

function Row({
    title,
    description,
    children,
}: {
    title: string;
    description: React.ReactNode;
    children: React.ReactNode;
}) {
    return (
        <div className="grid gap-3 px-4 py-4 md:grid-cols-[1fr_16rem] md:gap-8">
            <div className="space-y-1">
                <h3 className="text-sm font-medium">{title}</h3>
                <div className="text-sm text-muted-foreground">
                    {description}
                </div>
            </div>
            <div>{children}</div>
        </div>
    );
}

export default function WeddingSettings({ settings, limits, impact }: Props) {
    const [maxProfiles, setMaxProfiles] = useState(
        settings['guest.max_profiles'],
    );
    const [maxParty, setMaxParty] = useState(settings['rsvp.max_party_size']);
    const [enabled, setEnabled] = useState(settings['rsvp.enabled']);
    const overParty = countAbove(impact.partySizes, maxParty);
    const fullSessions = countAbove(
        impact.profilesPerSession,
        maxProfiles,
        true,
    );

    return (
        <>
            <Head title="Pengaturan" />
            <div className="flex flex-1 flex-col gap-4 p-4 md:p-6">
                <PageHeader
                    title="Pengaturan"
                    description="Batas dan sakelar operasional undangan. Nilai divalidasi server dan dibatasi plafon aman. Setiap perubahan tercatat di audit log."
                />

                <Form
                    {...update.form()}
                    options={{ preserveScroll: true }}
                    className="rounded-lg border border-border bg-card"
                >
                    {({ errors, processing, isDirty }) => (
                        <>
                            <div className="divide-y divide-border">
                                <Row
                                    title="Penerimaan RSVP"
                                    description="Bila dimatikan, tamu tidak bisa mengirim atau mengubah RSVP dari game. Jawaban lama tetap tersimpan; admin tetap bisa mencatat RSVP."
                                >
                                    <input
                                        type="hidden"
                                        name="rsvp[enabled]"
                                        value={enabled ? '1' : '0'}
                                    />
                                    <label className="flex items-center gap-2.5 text-sm">
                                        <button
                                            type="button"
                                            role="switch"
                                            aria-checked={enabled}
                                            aria-label="Penerimaan RSVP"
                                            onClick={() => setEnabled(!enabled)}
                                            className={`relative inline-flex h-6 w-11 shrink-0 rounded-full border-2 border-transparent transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none ${enabled ? 'bg-primary' : 'bg-input'}`}
                                        >
                                            <span
                                                className={`pointer-events-none block size-5 rounded-full bg-background shadow transition-transform ${enabled ? 'translate-x-5' : 'translate-x-0'}`}
                                            />
                                        </button>
                                        {enabled ? 'Dibuka' : 'Ditutup'}
                                    </label>
                                    <InputError
                                        message={errors['rsvp.enabled']}
                                    />
                                </Row>
                                <Row
                                    title="Maksimal orang per RSVP"
                                    description={
                                        <>
                                            Termasuk orang yang mengisi. Batas{' '}
                                            {limits['rsvp.max_party_size'].min}–
                                            {limits['rsvp.max_party_size'].max}.
                                            {overParty > 0 && (
                                                <span className="mt-1.5 flex items-start gap-1.5 text-amber-700 dark:text-amber-300">
                                                    <Info
                                                        className="mt-0.5 size-3.5 shrink-0"
                                                        aria-hidden="true"
                                                    />
                                                    {numberFormat.format(
                                                        overParty,
                                                    )}{' '}
                                                    RSVP tersimpan melebihi{' '}
                                                    {maxParty} orang. Data lama
                                                    tidak diubah; tamu baru
                                                    dibatasi saat memperbarui.
                                                </span>
                                            )}
                                        </>
                                    }
                                >
                                    <Label
                                        htmlFor="max-party"
                                        className="sr-only"
                                    >
                                        Maksimal orang per RSVP
                                    </Label>
                                    <Input
                                        id="max-party"
                                        name="rsvp[max_party_size]"
                                        type="number"
                                        min={limits['rsvp.max_party_size'].min}
                                        max={limits['rsvp.max_party_size'].max}
                                        value={maxParty}
                                        onChange={(e) =>
                                            setMaxParty(Number(e.target.value))
                                        }
                                    />
                                    <InputError
                                        message={errors['rsvp.max_party_size']}
                                    />
                                </Row>
                                <Row
                                    title="Maksimal profil per sesi browser"
                                    description={
                                        <>
                                            Plafon aman 3. Ini batas per
                                            browser, bukan per HP atau per
                                            orang.
                                            {fullSessions > 0 && (
                                                <span className="mt-1.5 flex items-start gap-1.5 text-amber-700 dark:text-amber-300">
                                                    <Info
                                                        className="mt-0.5 size-3.5 shrink-0"
                                                        aria-hidden="true"
                                                    />
                                                    {numberFormat.format(
                                                        fullSessions,
                                                    )}{' '}
                                                    sesi sudah mencapai{' '}
                                                    {maxProfiles} profil. Profil
                                                    yang ada tidak dihapus; sesi
                                                    itu hanya tidak bisa
                                                    menambah profil.
                                                </span>
                                            )}
                                        </>
                                    }
                                >
                                    <Label
                                        htmlFor="max-profiles"
                                        className="sr-only"
                                    >
                                        Maksimal profil per sesi browser
                                    </Label>
                                    <Input
                                        id="max-profiles"
                                        name="guest[max_profiles]"
                                        type="number"
                                        min={limits['guest.max_profiles'].min}
                                        max={limits['guest.max_profiles'].max}
                                        value={maxProfiles}
                                        onChange={(e) =>
                                            setMaxProfiles(
                                                Number(e.target.value),
                                            )
                                        }
                                    />
                                    <InputError
                                        message={errors['guest.max_profiles']}
                                    />
                                </Row>
                                <Row
                                    title="Target estimasi jumlah tamu"
                                    description="Dipakai sebagai pembanding di Overview. Ini estimasi acara, bukan jumlah profil atau kehadiran."
                                >
                                    <Label
                                        htmlFor="expected"
                                        className="sr-only"
                                    >
                                        Target estimasi jumlah tamu
                                    </Label>
                                    <Input
                                        id="expected"
                                        name="event[expected_guests]"
                                        type="number"
                                        min={
                                            limits['event.expected_guests'].min
                                        }
                                        max={
                                            limits['event.expected_guests'].max
                                        }
                                        defaultValue={
                                            settings['event.expected_guests']
                                        }
                                    />
                                    <InputError
                                        message={
                                            errors['event.expected_guests']
                                        }
                                    />
                                </Row>
                            </div>
                            <div className="flex items-center justify-between gap-3 border-t border-border bg-muted/40 px-4 py-3">
                                <p className="text-xs text-muted-foreground">
                                    Fitur hadiah, kenangan, dan konten akan
                                    menambah pengaturan di phase berikutnya.
                                </p>
                                <Button
                                    type="submit"
                                    disabled={
                                        processing ||
                                        (!isDirty &&
                                            enabled ===
                                                settings['rsvp.enabled'] &&
                                            maxParty ===
                                                settings[
                                                    'rsvp.max_party_size'
                                                ] &&
                                            maxProfiles ===
                                                settings['guest.max_profiles'])
                                    }
                                >
                                    {processing && <Spinner />}
                                    Simpan pengaturan
                                </Button>
                            </div>
                        </>
                    )}
                </Form>
            </div>
        </>
    );
}

WeddingSettings.layout = {
    breadcrumbs: [{ title: 'Pengaturan', href: edit() }],
};
