import { Form, Head } from '@inertiajs/react';
import { Info } from 'lucide-react';
import { useState } from 'react';
import InputError from '@/components/input-error';
import { PageHeader } from '@/components/page-header';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Spinner } from '@/components/ui/spinner';
import { formatBytes, numberFormat } from '@/lib/format';
import { edit, update } from '@/routes/wedding-settings';

type Settings = {
    'guest.max_profiles': number;
    'rsvp.max_party_size': number;
    'rsvp.enabled': boolean;
    'event.expected_guests': number;
    'memories.enabled': boolean;
    'memories.text_enabled': boolean;
    'memories.audio_enabled': boolean;
    'memories.video_enabled': boolean;
    'memories.text_max_chars': number;
    'memories.storage_limit_mb': number;
    'gifts.enabled': boolean;
    'gifts.gateway_enabled': boolean;
    'gifts.manual_enabled': boolean;
};
type GiftSwitch =
    | 'gifts.enabled'
    | 'gifts.gateway_enabled'
    | 'gifts.manual_enabled';
type MemorySwitch =
    | 'memories.enabled'
    | 'memories.text_enabled'
    | 'memories.audio_enabled'
    | 'memories.video_enabled';
type Props = {
    settings: Settings;
    memoryStorageBytes: number;
    gifts: {
        gatewayEnvironment: 'mock' | 'sandbox' | null;
        accountApproved: boolean;
    };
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

/** Accessible on/off switch backed by a hidden input, so the native form posts 1/0. */
function Switch({
    name,
    label,
    checked,
    onChange,
}: {
    name: string;
    label: string;
    checked: boolean;
    onChange: (value: boolean) => void;
}) {
    return (
        <label className="flex items-center gap-2.5 text-sm">
            <input type="hidden" name={name} value={checked ? '1' : '0'} />
            <button
                type="button"
                role="switch"
                aria-checked={checked}
                aria-label={label}
                onClick={() => onChange(!checked)}
                className={`relative inline-flex h-6 w-11 shrink-0 rounded-full border-2 border-transparent transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none ${checked ? 'bg-primary' : 'bg-input'}`}
            >
                <span
                    className={`pointer-events-none block size-5 rounded-full bg-background shadow transition-transform ${checked ? 'translate-x-5' : 'translate-x-0'}`}
                />
            </button>
            {checked ? 'Dibuka' : 'Ditutup'}
        </label>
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

export default function WeddingSettings({
    settings,
    limits,
    impact,
    memoryStorageBytes,
    gifts,
}: Props) {
    const [giftSwitches, setGiftSwitches] = useState<
        Record<GiftSwitch, boolean>
    >({
        'gifts.enabled': settings['gifts.enabled'],
        'gifts.gateway_enabled': settings['gifts.gateway_enabled'],
        'gifts.manual_enabled': settings['gifts.manual_enabled'],
    });
    const giftRows: [GiftSwitch, string, string][] = [
        [
            'gifts.enabled',
            'Penerimaan hadiah',
            'Sakelar utama pos Amplop. Menutup penerimaan tidak menghapus riwayat hadiah; tamu tetap bisa melanjutkan perjalanan.',
        ],
        [
            'gifts.gateway_enabled',
            'Pembayaran online (QRIS)',
            gifts.gatewayEnvironment === null
                ? 'Tidak akan tampil: belum ada penyedia pembayaran yang dikonfigurasi di server.'
                : `Aktif dengan penyedia ${gifts.gatewayEnvironment === 'mock' ? 'simulasi lokal' : 'Midtrans sandbox'} — uang uji, bukan uang sungguhan.`,
        ],
        [
            'gifts.manual_enabled',
            'Transfer bank + konfirmasi',
            gifts.accountApproved
                ? 'Tamu melihat rekening penerima yang disetujui dan bisa mengirim konfirmasi. Konfirmasi selalu menunggu dicocokkan dengan mutasi rekening.'
                : 'Tidak akan tampil: rekening penerima belum disetujui pengantin.',
        ],
    ];
    const [memorySwitches, setMemorySwitches] = useState<
        Record<MemorySwitch, boolean>
    >({
        'memories.enabled': settings['memories.enabled'],
        'memories.text_enabled': settings['memories.text_enabled'],
        'memories.audio_enabled': settings['memories.audio_enabled'],
        'memories.video_enabled': settings['memories.video_enabled'],
    });
    const [storageMb, setStorageMb] = useState(
        settings['memories.storage_limit_mb'],
    );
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
                    {({ errors, processing }) => (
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
                            <h2 className="border-y border-border bg-muted/40 px-4 py-2 text-sm font-semibold">
                                Kenangan (ucapan, voice note, video)
                            </h2>
                            <div className="divide-y divide-border">
                                <Row
                                    title="Penerimaan kenangan"
                                    description="Sakelar utama. Menutup penerimaan tidak menghapus kenangan yang sudah diterima; tamu tetap bisa melanjutkan perjalanan."
                                >
                                    <Switch
                                        name="memories[enabled]"
                                        label="Penerimaan kenangan"
                                        checked={
                                            memorySwitches['memories.enabled']
                                        }
                                        onChange={(v) =>
                                            setMemorySwitches({
                                                ...memorySwitches,
                                                'memories.enabled': v,
                                            })
                                        }
                                    />
                                </Row>
                                {(
                                    [
                                        ['text', 'Ucapan tulisan'],
                                        [
                                            'audio',
                                            'Voice note (maks. 10 dtk / 100 KB)',
                                        ],
                                        [
                                            'video',
                                            'Video (maks. 5 dtk / 500 KB)',
                                        ],
                                    ] as const
                                ).map(([k, title]) => {
                                    const key =
                                        `memories.${k}_enabled` as MemorySwitch;

                                    return (
                                        <Row
                                            key={k}
                                            title={title}
                                            description={
                                                k === 'text'
                                                    ? 'Satu ucapan aktif per profil, maksimal kiriman pertama + satu revisi.'
                                                    : 'Durasi, ukuran dan kuota revisi mengikuti keputusan produk dan tidak bisa diubah di sini.'
                                            }
                                        >
                                            <Switch
                                                name={`memories[${k}_enabled]`}
                                                label={title}
                                                checked={memorySwitches[key]}
                                                onChange={(v) =>
                                                    setMemorySwitches({
                                                        ...memorySwitches,
                                                        [key]: v,
                                                    })
                                                }
                                            />
                                        </Row>
                                    );
                                })}
                                <Row
                                    title="Batas karakter ucapan"
                                    description={`Antara ${limits['memories.text_max_chars'].min} dan ${limits['memories.text_max_chars'].max} karakter. Ucapan lama yang lebih panjang tetap tersimpan.`}
                                >
                                    <Label
                                        htmlFor="text-max"
                                        className="sr-only"
                                    >
                                        Batas karakter ucapan
                                    </Label>
                                    <Input
                                        id="text-max"
                                        name="memories[text_max_chars]"
                                        type="number"
                                        min={
                                            limits['memories.text_max_chars']
                                                .min
                                        }
                                        max={
                                            limits['memories.text_max_chars']
                                                .max
                                        }
                                        defaultValue={
                                            settings['memories.text_max_chars']
                                        }
                                    />
                                    <InputError
                                        message={
                                            errors['memories.text_max_chars']
                                        }
                                    />
                                </Row>
                                <Row
                                    title="Batas storage media (MB)"
                                    description={
                                        <>
                                            Total semua voice note dan video
                                            aktif, termasuk upload yang sedang
                                            diproses. Terpakai sekarang:{' '}
                                            <strong className="font-medium text-foreground">
                                                {formatBytes(
                                                    memoryStorageBytes,
                                                )}
                                            </strong>
                                            . Plafon aman{' '}
                                            {numberFormat.format(
                                                limits[
                                                    'memories.storage_limit_mb'
                                                ].max,
                                            )}{' '}
                                            MB.
                                            {memoryStorageBytes >
                                                storageMb * 1024 * 1024 && (
                                                <span className="mt-1 block text-amber-700 dark:text-amber-300">
                                                    Lebih kecil dari pemakaian
                                                    sekarang: upload media baru
                                                    akan ditolak.
                                                </span>
                                            )}
                                        </>
                                    }
                                >
                                    <Label
                                        htmlFor="storage-mb"
                                        className="sr-only"
                                    >
                                        Batas storage media dalam MB
                                    </Label>
                                    <Input
                                        id="storage-mb"
                                        name="memories[storage_limit_mb]"
                                        type="number"
                                        min={
                                            limits['memories.storage_limit_mb']
                                                .min
                                        }
                                        max={
                                            limits['memories.storage_limit_mb']
                                                .max
                                        }
                                        value={storageMb}
                                        onChange={(e) =>
                                            setStorageMb(Number(e.target.value))
                                        }
                                    />
                                    <InputError
                                        message={
                                            errors['memories.storage_limit_mb']
                                        }
                                    />
                                </Row>
                            </div>
                            <h2 className="border-y border-border bg-muted/40 px-4 py-2 text-sm font-semibold">
                                Hadiah (Amplop)
                            </h2>
                            <div className="divide-y divide-border">
                                {giftRows.map(([key, title, description]) => (
                                    <Row
                                        key={key}
                                        title={title}
                                        description={description}
                                    >
                                        <Switch
                                            name={`gifts[${key.slice(6)}]`}
                                            label={title}
                                            checked={giftSwitches[key]}
                                            onChange={(v) =>
                                                setGiftSwitches({
                                                    ...giftSwitches,
                                                    [key]: v,
                                                })
                                            }
                                        />
                                    </Row>
                                ))}
                            </div>
                            <div className="flex items-center justify-between gap-3 border-t border-border bg-muted/40 px-4 py-3">
                                <p className="text-xs text-muted-foreground">
                                    Pengaturan konten akan ditambahkan di phase
                                    berikutnya.
                                </p>
                                <Button type="submit" disabled={processing}>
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
