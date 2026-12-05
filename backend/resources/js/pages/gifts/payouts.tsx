import { Head } from '@inertiajs/react';
import { Ban, Check, Landmark, Plus, ShieldCheck, X } from 'lucide-react';
import { ConfirmAction } from '@/components/confirm-action';
import { EmptyState } from '@/components/empty-state';
import { Field, FormDialog, textareaClass } from '@/components/form-dialog';
import { formatRupiah, TestMoneyBadge } from '@/components/gift-badges';
import { PageHeader } from '@/components/page-header';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { NativeSelect } from '@/components/ui/native-select';
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from '@/components/ui/table';
import { formatDate, formatDateTime } from '@/lib/format';
import { index, store, voidMethod } from '@/routes/payouts';
import {
    cancel,
    decide,
    store as proposeAccount,
} from '@/routes/recipient-accounts';

type Account = {
    id: number;
    bankName: string;
    accountNumber: string;
    accountHolder: string;
    status: 'pending' | 'approved' | 'rejected' | 'cancelled' | 'superseded';
    proposedBy: string | null;
    proposedById: number;
    decidedBy: string | null;
    decisionNote: string | null;
    createdAt: string;
    decidedAt: string | null;
};
type Payout = {
    id: number;
    environment: 'sandbox' | 'live';
    amount: number;
    fee: number | null;
    receivedOn: string;
    reference: string;
    note: string | null;
    recordedBy: string | null;
    voidedAt: string | null;
    voidReason: string | null;
};
type Reconciliation = {
    environment: 'live' | 'sandbox';
    gross: number;
    giftCount: number;
    paidOut: number;
    fees: number;
    payoutCount: number;
    unaccounted: number;
};

const ACCOUNT_STATUS: Record<Account['status'], string> = {
    pending: 'Menunggu persetujuan',
    approved: 'Aktif',
    rejected: 'Ditolak',
    cancelled: 'Dibatalkan',
    superseded: 'Diganti',
};

function AccountLines({ a }: { a: Account }) {
    return (
        <>
            <p className="font-medium">{a.bankName}</p>
            <p className="font-mono text-lg tracking-wide tabular-nums">
                {a.accountNumber}
            </p>
            <p className="text-sm">a.n. {a.accountHolder}</p>
        </>
    );
}

export default function Payouts({
    current,
    pending,
    history,
    canApprove,
    userId,
    payouts,
    reconciliation,
}: {
    current: Account | null;
    pending: Account | null;
    history: Account[];
    canApprove: boolean;
    userId: number;
    payouts: Payout[];
    reconciliation: Reconciliation[];
}) {
    const ownProposal = pending?.proposedById === userId;

    return (
        <>
            <Head title="Pencairan Dana" />
            <div className="flex flex-1 flex-col gap-4 p-4 md:p-6">
                <PageHeader
                    title="Pencairan Dana"
                    description="Rekening penerima, catatan dana yang sudah masuk dari laporan settlement penyedia, dan rekonsiliasi. Tidak ada integrasi pencairan otomatis."
                />

                <section className="rounded-lg border border-border bg-card">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-2.5">
                        <h2 className="flex items-center gap-2 text-sm font-semibold">
                            <ShieldCheck
                                className="size-4 text-muted-foreground"
                                aria-hidden="true"
                            />
                            Rekening penerima transfer tamu
                        </h2>
                        {!pending && (
                            <FormDialog
                                trigger={
                                    <Button size="sm" variant="outline">
                                        <Plus />
                                        {current
                                            ? 'Usulkan perubahan'
                                            : 'Usulkan rekening'}
                                    </Button>
                                }
                                title="Usulkan rekening penerima"
                                description="Satu rekening untuk seluruh tamu. Berlaku setelah disetujui pengantin lain (bukan pengusul) dengan konfirmasi ulang. Pastikan rekening milik pengantin."
                                action={proposeAccount.form()}
                                submitLabel="Kirim usulan"
                            >
                                {(errors) => (
                                    <>
                                        <Field
                                            id="acc-bank"
                                            name="bankName"
                                            label="Nama bank"
                                            maxLength={60}
                                            required
                                            error={errors.bankName}
                                        />
                                        <Field
                                            id="acc-number"
                                            name="accountNumber"
                                            label="Nomor rekening"
                                            inputMode="numeric"
                                            autoComplete="off"
                                            maxLength={40}
                                            required
                                            error={errors.accountNumber}
                                        />
                                        <Field
                                            id="acc-holder"
                                            name="accountHolder"
                                            label="Nama pemilik rekening"
                                            maxLength={80}
                                            required
                                            error={errors.accountHolder}
                                        />
                                    </>
                                )}
                            </FormDialog>
                        )}
                    </div>
                    <div className="grid gap-4 p-4 md:grid-cols-2">
                        <div>
                            <p className="mb-1 text-xs text-muted-foreground">
                                Ditampilkan ke tamu
                            </p>
                            {current ? (
                                <>
                                    <AccountLines a={current} />
                                    <p className="mt-1 text-xs text-muted-foreground">
                                        Disetujui {current.decidedBy},{' '}
                                        {formatDateTime(current.decidedAt)}
                                    </p>
                                </>
                            ) : (
                                <p className="text-sm text-muted-foreground">
                                    Belum ada rekening yang disetujui; opsi
                                    transfer bank tidak tampil di game.
                                </p>
                            )}
                        </div>
                        {pending && (
                            <div className="rounded-md border border-amber-600/30 bg-amber-500/5 p-3">
                                <p className="mb-1 text-xs font-medium text-amber-800 dark:text-amber-300">
                                    Usulan menunggu persetujuan (oleh{' '}
                                    {pending.proposedBy})
                                </p>
                                <AccountLines a={pending} />
                                <div className="mt-3 flex flex-wrap gap-2">
                                    {canApprove && !ownProposal && (
                                        <>
                                            <ConfirmAction
                                                trigger={
                                                    <Button size="sm">
                                                        <Check />
                                                        Setujui
                                                    </Button>
                                                }
                                                title="Setujui rekening penerima?"
                                                description={
                                                    <>
                                                        <p>
                                                            Semua transfer tamu
                                                            setelah ini akan
                                                            diarahkan ke{' '}
                                                            {pending.bankName}{' '}
                                                            {
                                                                pending.accountNumber
                                                            }{' '}
                                                            a.n.{' '}
                                                            {
                                                                pending.accountHolder
                                                            }
                                                            .
                                                        </p>
                                                        <p>
                                                            Anda akan diminta
                                                            konfirmasi ulang
                                                            bila login terakhir
                                                            lebih dari 5 menit.
                                                        </p>
                                                    </>
                                                }
                                                confirmLabel="Setujui rekening"
                                                action={decide.post({
                                                    change: pending.id,
                                                    decision: 'approve',
                                                })}
                                            />
                                            <ConfirmAction
                                                trigger={
                                                    <Button
                                                        size="sm"
                                                        variant="outline"
                                                    >
                                                        <X />
                                                        Tolak
                                                    </Button>
                                                }
                                                title="Tolak usulan rekening?"
                                                description="Rekening aktif tidak berubah."
                                                confirmLabel="Tolak usulan"
                                                withReason
                                                destructive
                                                action={decide.post({
                                                    change: pending.id,
                                                    decision: 'reject',
                                                })}
                                            />
                                        </>
                                    )}
                                    {ownProposal && (
                                        <ConfirmAction
                                            trigger={
                                                <Button
                                                    size="sm"
                                                    variant="outline"
                                                >
                                                    Batalkan usulan
                                                </Button>
                                            }
                                            title="Batalkan usulan rekening?"
                                            description="Usulan tetap tercatat di riwayat."
                                            confirmLabel="Batalkan"
                                            action={cancel.post(pending.id)}
                                        />
                                    )}
                                    {!canApprove && !ownProposal && (
                                        <p className="text-xs text-muted-foreground">
                                            Hanya pengantin yang bisa
                                            menyetujui.
                                        </p>
                                    )}
                                    {ownProposal && (
                                        <p className="w-full text-xs text-muted-foreground">
                                            Menunggu persetujuan pengantin lain.
                                        </p>
                                    )}
                                </div>
                            </div>
                        )}
                    </div>
                    {history.length > 0 && (
                        <details className="border-t border-border px-4 py-2.5 text-sm">
                            <summary className="cursor-pointer text-muted-foreground">
                                Riwayat rekening ({history.length})
                            </summary>
                            <ul className="mt-2 space-y-1 text-xs">
                                {history.map((h) => (
                                    <li key={h.id}>
                                        {formatDateTime(
                                            h.decidedAt ?? h.createdAt,
                                        )}{' '}
                                        · {ACCOUNT_STATUS[h.status]} ·{' '}
                                        {h.bankName} …
                                        {h.accountNumber.slice(-4)} · diusulkan{' '}
                                        {h.proposedBy}
                                        {h.decidedBy &&
                                            `, diputuskan ${h.decidedBy}`}
                                        {h.decisionNote &&
                                            ` — ${h.decisionNote}`}
                                    </li>
                                ))}
                            </ul>
                        </details>
                    )}
                </section>

                <section className="rounded-lg border border-border bg-card">
                    <h2 className="border-b border-border px-4 py-2.5 text-sm font-semibold">
                        Rekonsiliasi QRIS online
                    </h2>
                    <div className="hidden md:block">
                        <Table>
                            <caption className="sr-only">
                                Rekonsiliasi hadiah online dengan pencairan
                            </caption>
                            <TableHeader>
                                <TableRow className="hover:bg-transparent">
                                    <TableHead scope="col">Jenis</TableHead>
                                    <TableHead
                                        scope="col"
                                        className="text-right"
                                    >
                                        Hadiah berhasil
                                    </TableHead>
                                    <TableHead
                                        scope="col"
                                        className="text-right"
                                    >
                                        Dana masuk tercatat
                                    </TableHead>
                                    <TableHead
                                        scope="col"
                                        className="text-right"
                                    >
                                        Biaya tercatat
                                    </TableHead>
                                    <TableHead
                                        scope="col"
                                        className="text-right"
                                    >
                                        Belum tercatat
                                    </TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {reconciliation.map((r) => (
                                    <TableRow key={r.environment}>
                                        <TableCell>
                                            {r.environment === 'live' ? (
                                                'Uang nyata'
                                            ) : (
                                                <TestMoneyBadge />
                                            )}
                                        </TableCell>
                                        <TableCell className="text-right tabular-nums">
                                            {formatRupiah(r.gross)}
                                            <span className="block text-xs text-muted-foreground">
                                                {r.giftCount} hadiah
                                            </span>
                                        </TableCell>
                                        <TableCell className="text-right tabular-nums">
                                            {formatRupiah(r.paidOut)}
                                        </TableCell>
                                        <TableCell className="text-right tabular-nums">
                                            {formatRupiah(r.fees)}
                                        </TableCell>
                                        <TableCell className="text-right font-medium tabular-nums">
                                            {formatRupiah(r.unaccounted)}
                                        </TableCell>
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                    </div>
                    <dl className="divide-y divide-border md:hidden">
                        {reconciliation.map((r) => (
                            <div
                                key={r.environment}
                                className="space-y-1 px-4 py-3 text-sm"
                            >
                                <dt className="font-medium">
                                    {r.environment === 'live' ? (
                                        'Uang nyata'
                                    ) : (
                                        <TestMoneyBadge />
                                    )}
                                </dt>
                                {(
                                    [
                                        ['Hadiah berhasil', r.gross],
                                        ['Dana masuk tercatat', r.paidOut],
                                        ['Biaya tercatat', r.fees],
                                        ['Belum tercatat', r.unaccounted],
                                    ] as const
                                ).map(([label, value]) => (
                                    <dd
                                        key={label}
                                        className="flex justify-between gap-3"
                                    >
                                        <span className="text-muted-foreground">
                                            {label}
                                        </span>
                                        <span className="tabular-nums">
                                            {formatRupiah(value)}
                                        </span>
                                    </dd>
                                ))}
                            </div>
                        ))}
                    </dl>
                    <p className="border-t border-border px-4 py-2 text-xs text-muted-foreground">
                        "Belum tercatat" = hadiah berhasil − dana masuk − biaya
                        yang sudah dicatat. Bisa berisi dana yang belum
                        dicairkan atau biaya yang belum dilaporkan; bukan
                        berarti hilang. Transfer bank & tunai langsung ke
                        rekening/tangan pengantin, tidak lewat pencairan.
                    </p>
                </section>

                <section className="rounded-lg border border-border bg-card">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-2.5">
                        <h2 className="text-sm font-semibold">
                            Catatan pencairan
                        </h2>
                        <FormDialog
                            trigger={
                                <Button size="sm">
                                    <Plus />
                                    Catat pencairan
                                </Button>
                            }
                            title="Catat dana masuk dari penyedia"
                            description="Salin dari laporan settlement penyedia pembayaran. Dibatalkan dengan alasan bila salah, tidak dihapus."
                            action={store.form()}
                            submitLabel="Simpan"
                        >
                            {(errors) => (
                                <>
                                    <div className="grid gap-1.5">
                                        <Label htmlFor="po-env">Jenis</Label>
                                        <NativeSelect
                                            id="po-env"
                                            name="environment"
                                            defaultValue="sandbox"
                                        >
                                            <option value="sandbox">
                                                Uang uji (sandbox)
                                            </option>
                                            <option value="live">
                                                Uang nyata
                                            </option>
                                        </NativeSelect>
                                    </div>
                                    <Field
                                        id="po-amount"
                                        name="amount"
                                        label="Dana masuk (Rp)"
                                        type="number"
                                        inputMode="numeric"
                                        min={1}
                                        required
                                        error={errors.amount}
                                    />
                                    <Field
                                        id="po-fee"
                                        name="fee"
                                        label="Biaya (Rp, kosongkan bila tidak diketahui)"
                                        type="number"
                                        inputMode="numeric"
                                        min={0}
                                        error={errors.fee}
                                    />
                                    <Field
                                        id="po-date"
                                        name="receivedOn"
                                        label="Tanggal diterima"
                                        type="date"
                                        required
                                        error={errors.receivedOn}
                                    />
                                    <Field
                                        id="po-ref"
                                        name="reference"
                                        label="Referensi settlement"
                                        maxLength={80}
                                        required
                                        error={errors.reference}
                                    />
                                    <div className="grid gap-1.5">
                                        <Label htmlFor="po-note">
                                            Catatan (opsional)
                                        </Label>
                                        <textarea
                                            id="po-note"
                                            name="note"
                                            maxLength={500}
                                            className={textareaClass}
                                        />
                                    </div>
                                </>
                            )}
                        </FormDialog>
                    </div>
                    {payouts.length === 0 ? (
                        <EmptyState icon={Landmark} title="Belum ada pencairan">
                            Catat dana yang masuk ke rekening dari laporan
                            settlement penyedia pembayaran.
                        </EmptyState>
                    ) : (
                        <ul className="divide-y divide-border">
                            {payouts.map((p) => (
                                <li
                                    key={p.id}
                                    className={`flex flex-wrap items-start justify-between gap-3 px-4 py-3 text-sm ${p.voidedAt ? 'opacity-60' : ''}`}
                                >
                                    <div className="min-w-0 space-y-0.5">
                                        <p
                                            className={`font-medium tabular-nums ${p.voidedAt ? 'line-through' : ''}`}
                                        >
                                            {formatRupiah(p.amount)}{' '}
                                            <span className="text-xs font-normal text-muted-foreground">
                                                biaya {formatRupiah(p.fee)}
                                            </span>
                                        </p>
                                        <p className="flex flex-wrap items-center gap-1 text-xs text-muted-foreground">
                                            {formatDate(p.receivedOn)} ·{' '}
                                            {p.reference} · dicatat{' '}
                                            {p.recordedBy}
                                            {p.environment === 'sandbox' && (
                                                <TestMoneyBadge />
                                            )}
                                        </p>
                                        {p.voidedAt && (
                                            <p className="text-xs">
                                                Dibatalkan — {p.voidReason}
                                            </p>
                                        )}
                                    </div>
                                    {!p.voidedAt && (
                                        <ConfirmAction
                                            trigger={
                                                <Button
                                                    size="sm"
                                                    variant="ghost"
                                                    aria-label={`Batalkan catatan ${p.reference}`}
                                                >
                                                    <Ban />
                                                    Batalkan
                                                </Button>
                                            }
                                            title="Batalkan catatan pencairan?"
                                            description="Catatan tetap tersimpan dengan alasan dan tidak dihitung lagi di rekonsiliasi."
                                            confirmLabel="Batalkan catatan"
                                            withReason
                                            reasonRequired
                                            destructive
                                            action={voidMethod.post(p.id)}
                                        />
                                    )}
                                </li>
                            ))}
                        </ul>
                    )}
                </section>
            </div>
        </>
    );
}

Payouts.layout = {
    breadcrumbs: [{ title: 'Pencairan Dana', href: index() }],
};
