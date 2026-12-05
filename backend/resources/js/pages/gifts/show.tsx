import { Form, Head, Link } from '@inertiajs/react';
import { Eye, Undo2 } from 'lucide-react';
import { useState } from 'react';
import { Field, FormDialog, textareaClass } from '@/components/form-dialog';
import {
    AnonymousBadge,
    formatRupiah,
    GIFT_SOURCE_LABELS,
    GIFT_STATUS_LABELS,
    GiftStatusBadge,
    ReviewBadge,
    TestMoneyBadge,
} from '@/components/gift-badges';
import type { GiftStatus } from '@/components/gift-badges';
import InputError from '@/components/input-error';
import { PageHeader } from '@/components/page-header';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { Spinner } from '@/components/ui/spinner';
import { formatDateTime } from '@/lib/format';
import type { GiftRow } from '@/pages/gifts/index';
import { show as guestShow } from '@/routes/guests';
import { correct, index, reveal, review } from '@/routes/gifts';

type Gift = GiftRow & {
    transactionId: string | null;
    provider: string | null;
    paymentType: string | null;
    net: number | null;
    expiresAt: string | null;
    transferredAt: string | null;
    reviewedBy: string | null;
    reviewedAt: string | null;
    recordedBy: string | null;
};
type GiftEvent = {
    id: number;
    type: string;
    from: GiftStatus | null;
    to: GiftStatus | null;
    actorType: 'guest' | 'admin' | 'provider' | 'system';
    actor: string | null;
    reason: string | null;
    data: Record<string, unknown> | null;
    createdAt: string;
};

export const EVENT_LABELS: Record<string, string> = {
    created: 'Checkout dibuat',
    claimed: 'Tamu mengirim konfirmasi transfer',
    recorded: 'Amplop tunai dicatat',
    provider_status: 'Status dari penyedia pembayaran',
    notification: 'Notifikasi diterima (tanpa perubahan)',
    checkout_failed: 'Checkout gagal dibuat',
    verified: 'Transfer diverifikasi',
    rejected: 'Konfirmasi ditolak',
    reversed: 'Dibatalkan lewat koreksi',
    replacement: 'Pengganti hasil koreksi',
    amount_mismatch: 'Nominal dari penyedia tidak cocok',
    currency_mismatch: 'Mata uang tidak cocok',
    order_mismatch: 'Order tidak cocok',
    amount_missing: 'Nominal dari penyedia tidak ada',
};
export const ACTOR: Record<GiftEvent['actorType'], string> = {
    guest: 'Tamu',
    admin: 'Admin',
    provider: 'Penyedia pembayaran',
    system: 'Sistem',
};

function ReviewForm({ id }: { id: string }) {
    const [decision, setDecision] = useState<'verify' | 'reject'>('verify');

    return (
        <Form
            {...review.form(id)}
            options={{ preserveScroll: true }}
            className="grid gap-3"
        >
            {({ errors, processing }) => (
                <>
                    <fieldset className="flex flex-wrap gap-4 text-sm">
                        <legend className="sr-only">Keputusan</legend>
                        {(
                            [
                                ['verify', 'Dana masuk, verifikasi'],
                                ['reject', 'Tidak ditemukan, tolak'],
                            ] as const
                        ).map(([value, label]) => (
                            <label
                                key={value}
                                className="flex items-center gap-2"
                            >
                                <input
                                    type="radio"
                                    name="decision"
                                    value={value}
                                    checked={decision === value}
                                    onChange={() => setDecision(value)}
                                />
                                {label}
                            </label>
                        ))}
                    </fieldset>
                    {decision === 'verify' && (
                        <div className="flex items-start gap-2">
                            <Checkbox
                                id="statement"
                                name="statementChecked"
                                value="1"
                            />
                            <Label
                                htmlFor="statement"
                                className="leading-snug font-normal"
                            >
                                Saya sudah mencocokkan nominal dan waktu dengan
                                mutasi rekening (bukan hanya dari bukti foto).
                            </Label>
                        </div>
                    )}
                    <InputError message={errors.statementChecked} />
                    <div className="grid gap-1.5">
                        <Label htmlFor="review-note">
                            {decision === 'reject'
                                ? 'Alasan penolakan'
                                : 'Catatan (opsional)'}
                        </Label>
                        <textarea
                            id="review-note"
                            name="note"
                            maxLength={500}
                            className={textareaClass}
                        />
                        <InputError message={errors.note} />
                    </div>
                    <InputError message={errors.gift} />
                    <Button
                        type="submit"
                        disabled={processing}
                        variant={
                            decision === 'reject' ? 'destructive' : 'default'
                        }
                        className="justify-self-start"
                    >
                        {processing && <Spinner />}
                        {decision === 'verify'
                            ? 'Verifikasi transfer'
                            : 'Tolak konfirmasi'}
                    </Button>
                </>
            )}
        </Form>
    );
}

function Item({
    label,
    children,
}: {
    label: string;
    children: React.ReactNode;
}) {
    return (
        <div className="grid grid-cols-[9rem_1fr] gap-2 px-4 py-2.5 text-sm">
            <dt className="text-muted-foreground">{label}</dt>
            <dd className="min-w-0 break-words">{children}</dd>
        </div>
    );
}

export default function GiftShow({
    gift,
    revealed,
    proofUrl,
    events,
    maxManual,
}: {
    gift: Gift;
    revealed: boolean;
    proofUrl: string | null;
    events: GiftEvent[];
    maxManual: number;
}) {
    const canCorrect = gift.status === 'paid' && gift.source !== 'gateway';
    const canReview = gift.source === 'manual' && gift.status === 'pending';

    return (
        <>
            <Head title="Detail hadiah" />
            <div className="flex flex-1 flex-col gap-4 p-4 md:p-6">
                <PageHeader
                    title={`${GIFT_SOURCE_LABELS[gift.source]} · ${formatRupiah(gift.amount)}`}
                    description={`Status: ${GIFT_STATUS_LABELS[gift.status]}. Riwayat di bawah tidak pernah diubah atau dihapus.`}
                    actions={
                        canCorrect && (
                            <FormDialog
                                trigger={
                                    <Button variant="outline">
                                        <Undo2 />
                                        Koreksi
                                    </Button>
                                }
                                title="Koreksi hadiah"
                                description="Catatan ini dibatalkan (tetap tersimpan dengan alasan). Isi nominal pengganti bila nominalnya salah; kosongkan bila hadiah memang tidak ada."
                                action={correct.form(gift.id)}
                                submitLabel="Simpan koreksi"
                                destructive
                            >
                                {(errors) => (
                                    <>
                                        <Field
                                            id="replacement"
                                            name="replacementAmount"
                                            label="Nominal pengganti (Rp, opsional)"
                                            type="number"
                                            inputMode="numeric"
                                            min={1000}
                                            max={maxManual}
                                            error={errors.replacementAmount}
                                        />
                                        <div className="grid gap-1.5">
                                            <Label htmlFor="correct-reason">
                                                Alasan koreksi
                                            </Label>
                                            <textarea
                                                id="correct-reason"
                                                name="reason"
                                                required
                                                minLength={5}
                                                maxLength={500}
                                                className={textareaClass}
                                            />
                                            <InputError
                                                message={errors.reason}
                                            />
                                        </div>
                                    </>
                                )}
                            </FormDialog>
                        )
                    }
                />

                <div className="flex flex-wrap gap-1.5">
                    <GiftStatusBadge status={gift.status} />
                    {gift.testMoney && <TestMoneyBadge />}
                    {gift.anonymous && <AnonymousBadge />}
                    {gift.needsReview && <ReviewBadge />}
                </div>

                <div className="grid gap-4 xl:grid-cols-[1fr_24rem]">
                    <div className="space-y-4">
                        <section className="rounded-lg border border-border bg-card">
                            <h2 className="border-b border-border px-4 py-2.5 text-sm font-semibold">
                                Rincian
                            </h2>
                            <dl className="divide-y divide-border">
                                <Item label="Dari">
                                    {revealed ? (
                                        gift.profileId ? (
                                            <Link
                                                href={guestShow(gift.profileId)}
                                                className="underline underline-offset-4"
                                            >
                                                {gift.displayName}
                                            </Link>
                                        ) : (
                                            (gift.displayName ?? 'Tanpa nama')
                                        )
                                    ) : (
                                        <span className="flex flex-wrap items-center gap-2">
                                            Anonim
                                            <Button
                                                asChild
                                                variant="outline"
                                                size="sm"
                                            >
                                                <a href={reveal(gift.id).url}>
                                                    <Eye />
                                                    Tampilkan untuk rekonsiliasi
                                                </a>
                                            </Button>
                                        </span>
                                    )}
                                </Item>
                                {revealed && gift.senderName && (
                                    <Item label="Nama pengirim">
                                        {gift.senderName}
                                    </Item>
                                )}
                                <Item label="Nominal">
                                    {formatRupiah(gift.amount)}
                                </Item>
                                <Item label="Biaya / bersih">
                                    {formatRupiah(gift.fee)} /{' '}
                                    {formatRupiah(gift.net)}
                                </Item>
                                {gift.reference && (
                                    <Item label="Referensi tamu">
                                        {gift.reference}
                                    </Item>
                                )}
                                {gift.transferredAt && (
                                    <Item label="Waktu transfer">
                                        {formatDateTime(gift.transferredAt)}
                                    </Item>
                                )}
                                {gift.orderId && (
                                    <Item label="Order ID">
                                        <code className="text-xs">
                                            {gift.orderId}
                                        </code>
                                    </Item>
                                )}
                                {gift.transactionId && (
                                    <Item label="ID transaksi">
                                        <code className="text-xs">
                                            {gift.transactionId}
                                        </code>{' '}
                                        ({gift.paymentType ?? '—'})
                                    </Item>
                                )}
                                <Item label="Dibuat">
                                    {formatDateTime(gift.createdAt)}
                                </Item>
                                {gift.paidAt && (
                                    <Item label="Diterima">
                                        {formatDateTime(gift.paidAt)}
                                    </Item>
                                )}
                                {gift.reviewedBy && (
                                    <Item label="Ditinjau">
                                        {gift.reviewedBy},{' '}
                                        {formatDateTime(gift.reviewedAt)}
                                    </Item>
                                )}
                                {gift.recordedBy && (
                                    <Item label="Dicatat oleh">
                                        {gift.recordedBy}
                                    </Item>
                                )}
                            </dl>
                        </section>

                        <section className="rounded-lg border border-border bg-card">
                            <h2 className="border-b border-border px-4 py-2.5 text-sm font-semibold">
                                Riwayat
                            </h2>
                            <ol className="divide-y divide-border">
                                {events.map((e) => (
                                    <li
                                        key={e.id}
                                        className="px-4 py-2.5 text-sm"
                                    >
                                        <div className="flex flex-wrap items-baseline justify-between gap-2">
                                            <span className="font-medium">
                                                {EVENT_LABELS[e.type] ?? e.type}
                                                {e.from &&
                                                    e.to &&
                                                    e.from !== e.to &&
                                                    ` · ${GIFT_STATUS_LABELS[e.from]} → ${GIFT_STATUS_LABELS[e.to]}`}
                                            </span>
                                            <time className="text-xs text-muted-foreground tabular-nums">
                                                {formatDateTime(e.createdAt)}
                                            </time>
                                        </div>
                                        <p className="text-xs text-muted-foreground">
                                            {e.actor ?? ACTOR[e.actorType]}
                                            {e.reason && ` — ${e.reason}`}
                                        </p>
                                    </li>
                                ))}
                            </ol>
                        </section>
                    </div>

                    <div className="space-y-4">
                        {canReview && (
                            <section className="rounded-lg border border-amber-600/30 bg-card p-4">
                                <h2 className="mb-1 text-sm font-semibold">
                                    Cocokkan dengan mutasi rekening
                                </h2>
                                <p className="mb-3 text-xs text-muted-foreground">
                                    Konfirmasi tamu belum membuktikan dana
                                    masuk. Cek mutasi rekening penerima, lalu
                                    putuskan.
                                </p>
                                <ReviewForm id={gift.id} />
                            </section>
                        )}
                        {gift.hasProof && (
                            <section className="rounded-lg border border-border bg-card p-4">
                                <h2 className="mb-2 text-sm font-semibold">
                                    Bukti transfer dari tamu
                                </h2>
                                {proofUrl ? (
                                    <a
                                        href={proofUrl}
                                        target="_blank"
                                        rel="noreferrer"
                                    >
                                        <img
                                            src={proofUrl}
                                            alt="Bukti transfer yang diunggah tamu"
                                            loading="lazy"
                                            className="max-h-96 w-full rounded-md border border-border object-contain"
                                        />
                                    </a>
                                ) : (
                                    <p className="text-xs text-muted-foreground">
                                        Disembunyikan karena hadiah anonim.
                                        Tampilkan identitas untuk melihat bukti.
                                    </p>
                                )}
                                <p className="mt-2 text-xs text-muted-foreground">
                                    Bukti foto saja tidak cukup untuk
                                    verifikasi.
                                </p>
                            </section>
                        )}
                    </div>
                </div>
            </div>
        </>
    );
}

GiftShow.layout = {
    breadcrumbs: [
        { title: 'Wedding Gift', href: index() },
        { title: 'Detail', href: '#' },
    ],
};
