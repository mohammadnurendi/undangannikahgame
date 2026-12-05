import { Head, Link, router } from '@inertiajs/react';
import {
    ArrowDown,
    ArrowUp,
    Eye,
    History,
    Plus,
    Save,
    Send,
    Trash2,
    Upload,
    X,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { ConfirmAction } from '@/components/confirm-action';
import { textareaClass } from '@/components/form-dialog';
import InputError from '@/components/input-error';
import { PageHeader } from '@/components/page-header';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Spinner } from '@/components/ui/spinner';
import { formatBytes, formatDateTime } from '@/lib/format';
import { cn } from '@/lib/utils';
import {
    discard,
    draft,
    edit,
    preview,
    publish,
    restore,
} from '@/routes/content';
import { store as uploadAsset } from '@/routes/content-assets';

type FieldType =
    | 'text'
    | 'textarea'
    | 'number'
    | 'color'
    | 'datetime'
    | 'url'
    | 'image'
    | 'audio'
    | 'video'
    | 'list';
type Field = {
    key: string;
    label: string;
    type: FieldType;
    required?: boolean;
    max?: number;
    min?: number;
    step?: number;
    group?: string;
    hint?: string;
    item?: string;
    fields?: Field[];
};
type Asset = {
    id: string;
    kind: 'image' | 'audio' | 'video';
    url: string;
    name: string | null;
    bytes: number;
    width: number | null;
    height: number | null;
    durationMs: number | null;
};
type RevisionMeta = {
    id: number;
    version: number;
    state: string;
    author: string | null;
    publishedBy: string | null;
    publishedAt: string | null;
    restoredFrom: number | null;
    updatedAt: string;
};
type Values = Record<string, unknown>;
type Limits = {
    image: { max_bytes: number; min_side: number; max_side: number };
    audio: { max_bytes: number; max_seconds: number };
    video: { max_bytes: number; max_seconds: number; max_side: number };
};

function getPath(obj: unknown, path: string): unknown {
    return path
        .split('.')
        .reduce<unknown>(
            (acc, key) =>
                acc && typeof acc === 'object'
                    ? (acc as Record<string, unknown>)[key]
                    : undefined,
            obj,
        );
}

function setPath(obj: Values, path: string, value: unknown): Values {
    const [head, ...rest] = path.split('.');
    const copy: Values = Array.isArray(obj)
        ? ([...obj] as unknown as Values)
        : { ...obj };
    copy[head] =
        rest.length === 0
            ? value
            : setPath((copy[head] as Values) ?? {}, rest.join('.'), value);

    return copy;
}

function xsrf(): string {
    const match = document.cookie.match(/(?:^|; )XSRF-TOKEN=([^;]+)/);

    return match ? decodeURIComponent(match[1]) : '';
}

function AssetField({
    field,
    id,
    value,
    asset,
    limits,
    onChange,
    onUploaded,
}: {
    field: Field;
    id: string;
    value: string | null;
    asset: Asset | undefined;
    limits: Limits;
    onChange: (value: string | null) => void;
    onUploaded: (asset: Asset) => void;
}) {
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const kind = field.type as 'image' | 'audio' | 'video';
    const limit = limits[kind];

    const upload = async (file: File) => {
        setBusy(true);
        setError(null);
        const form = new FormData();
        form.append('file', file);
        form.append('kind', kind);
        try {
            const response = await fetch(uploadAsset().url, {
                method: 'POST',
                body: form,
                credentials: 'same-origin',
                headers: {
                    Accept: 'application/json',
                    'X-XSRF-TOKEN': xsrf(),
                    'X-Requested-With': 'XMLHttpRequest',
                },
            });
            const json = await response.json().catch(() => null);
            if (!response.ok) {
                setError(
                    json?.message ??
                        json?.errors?.file?.[0] ??
                        'Unggahan gagal. Coba lagi.',
                );

                return;
            }
            onUploaded(json.data as Asset);
            onChange((json.data as Asset).id);
        } catch {
            setError('Koneksi terputus saat mengunggah. Coba lagi.');
        } finally {
            setBusy(false);
        }
    };

    return (
        <div className="grid gap-2">
            {value && asset ? (
                <div className="flex flex-wrap items-center gap-3 rounded-md border border-border p-2">
                    {kind === 'image' ? (
                        <img
                            src={asset.url}
                            alt=""
                            className="size-20 rounded object-cover"
                        />
                    ) : kind === 'video' ? (
                        <video
                            controls
                            preload="none"
                            playsInline
                            src={asset.url}
                            className="h-28 max-w-full rounded"
                        />
                    ) : (
                        <audio
                            controls
                            preload="none"
                            src={asset.url}
                            className="h-9 w-64 max-w-full"
                        />
                    )}
                    <div className="min-w-0 text-xs text-muted-foreground">
                        <p className="truncate">{asset.name ?? asset.id}</p>
                        <p>
                            {formatBytes(asset.bytes)}
                            {asset.width &&
                                ` · ${asset.width}×${asset.height} px`}
                            {asset.durationMs &&
                                ` · ${Math.round(asset.durationMs / 1000)} dtk`}
                        </p>
                    </div>
                    <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => onChange(null)}
                        aria-label={`Hapus ${field.label}`}
                    >
                        <X />
                        Hapus
                    </Button>
                </div>
            ) : value ? (
                <p className="text-xs text-muted-foreground">
                    Berkas terpilih ({value}).
                </p>
            ) : null}
            <label
                htmlFor={id}
                className={cn(
                    'inline-flex w-fit cursor-pointer items-center gap-2 rounded-md border border-input px-3 py-1.5 text-sm focus-within:ring-2 focus-within:ring-ring hover:bg-muted',
                    busy && 'pointer-events-none opacity-60',
                )}
            >
                {busy ? <Spinner /> : <Upload className="size-4" />}
                {busy
                    ? 'Mengunggah…'
                    : value
                      ? 'Ganti berkas'
                      : 'Unggah berkas'}
                <input
                    id={id}
                    type="file"
                    className="sr-only"
                    accept={
                        kind === 'image'
                            ? 'image/jpeg,image/png,image/webp'
                            : kind === 'video'
                              ? 'video/mp4'
                              : 'audio/mpeg,audio/ogg,audio/mp4,.m4a'
                    }
                    onChange={(e) => {
                        const file = e.target.files?.[0];
                        e.target.value = '';
                        if (file) void upload(file);
                    }}
                />
            </label>
            <p className="text-xs text-muted-foreground">
                {kind === 'video'
                    ? `MP4 H.264 (suara AAC), maks. ${formatBytes(limits.video.max_bytes)} dan ${limits.video.max_seconds} detik. Tidak dikonversi ulang.`
                    : kind === 'image'
                      ? `JPG, PNG atau WebP, maks. ${formatBytes(limit.max_bytes)}, sisi ${limits.image.min_side}–${limits.image.max_side} px. Disarankan WebP ±1600 px.`
                      : `MP3, OGG atau M4A, maks. ${formatBytes(limit.max_bytes)} dan ${limits.audio.max_seconds} detik.`}
            </p>
            {error && (
                <p role="alert" className="text-sm text-destructive">
                    {error}
                </p>
            )}
        </div>
    );
}

export default function ContentEdit({
    section,
    title,
    sections,
    fields,
    values: initial,
    lockVersion,
    published,
    draft: currentDraft,
    revisions,
    assets: initialAssets,
    limits,
    errors = {},
}: {
    section: string;
    title: string;
    sections: Record<string, string>;
    fields: Field[];
    values: Values;
    lockVersion: number;
    published: RevisionMeta | null;
    draft: RevisionMeta | null;
    revisions: RevisionMeta[];
    assets: Record<string, Asset>;
    limits: Limits;
    errors?: Record<string, string>;
}) {
    const [values, setValues] = useState<Values>(initial);
    const [assets, setAssets] = useState<Record<string, Asset>>(initialAssets);
    const [saving, setSaving] = useState(false);
    const dirty = useMemo(
        () => JSON.stringify(values) !== JSON.stringify(initial),
        [values, initial],
    );

    // Server data after save/publish/restore replaces the local copy.
    useEffect(() => setValues(initial), [initial]);
    useEffect(() => setAssets(initialAssets), [initialAssets]);
    useEffect(() => {
        if (!dirty) return;
        const warn = (e: BeforeUnloadEvent) => e.preventDefault();
        window.addEventListener('beforeunload', warn);
        const removeRouterGuard = router.on('before', (event) => {
            const sameSection = event.detail.visit.url.pathname.startsWith(
                edit(section).url,
            );

            return sameSection || event.detail.visit.method !== 'get'
                ? true
                : window.confirm(
                      'Ada perubahan yang belum disimpan. Tinggalkan halaman ini?',
                  );
        });

        return () => {
            window.removeEventListener('beforeunload', warn);
            removeRouterGuard();
        };
    }, [dirty, section]);

    const update = (path: string, value: unknown) =>
        setValues((v) => setPath(v, path, value));
    const groups = fields.reduce<Record<string, Field[]>>((acc, f) => {
        (acc[f.group ?? title] ??= []).push(f);

        return acc;
    }, {});

    const save = () => {
        setSaving(true);
        router.put(
            draft(section).url,
            { data: values as never, lockVersion },
            {
                preserveScroll: true,
                onFinish: () => setSaving(false),
            },
        );
    };

    const renderInput = (field: Field, path: string, id: string) => {
        const value = getPath(values, path);
        const error = errors[path];
        const common = {
            id,
            'aria-invalid': error ? true : undefined,
            'aria-describedby': field.hint ? `${id}-hint` : undefined,
        };
        let control: React.ReactNode;
        switch (field.type) {
            case 'textarea':
                control = (
                    <textarea
                        {...common}
                        className={textareaClass}
                        rows={3}
                        maxLength={field.max}
                        value={(value as string) ?? ''}
                        onChange={(e) => update(path, e.target.value)}
                    />
                );
                break;
            case 'number':
                control = (
                    <Input
                        {...common}
                        type="number"
                        min={field.min}
                        max={field.max}
                        step={field.step}
                        value={(value as number | string) ?? ''}
                        onChange={(e) => update(path, e.target.value)}
                        className="w-32"
                    />
                );
                break;
            case 'color':
                control = (
                    <div className="flex items-center gap-2">
                        <input
                            {...common}
                            type="color"
                            value={(value as string) ?? '#000000'}
                            onChange={(e) => update(path, e.target.value)}
                            className="h-9 w-12 cursor-pointer rounded border border-input bg-transparent"
                        />
                        <code className="text-xs">{value as string}</code>
                    </div>
                );
                break;
            case 'datetime':
                control = (
                    <Input
                        {...common}
                        type="datetime-local"
                        value={(value as string) ?? ''}
                        onChange={(e) => update(path, e.target.value || null)}
                        className="w-60"
                    />
                );
                break;
            case 'image':
            case 'audio':
            case 'video':
                control = (
                    <AssetField
                        field={field}
                        id={id}
                        value={(value as string) ?? null}
                        asset={value ? assets[value as string] : undefined}
                        limits={limits}
                        onChange={(v) => update(path, v)}
                        onUploaded={(a) =>
                            setAssets((all) => ({ ...all, [a.id]: a }))
                        }
                    />
                );
                break;
            default:
                control = (
                    <Input
                        {...common}
                        type={field.type === 'url' ? 'url' : 'text'}
                        maxLength={field.max}
                        value={(value as string) ?? ''}
                        onChange={(e) => update(path, e.target.value)}
                    />
                );
        }

        return (
            <div key={path} className="grid gap-1.5">
                <Label htmlFor={id}>
                    {field.label}
                    {field.required && (
                        <span className="text-destructive" aria-hidden="true">
                            {' '}
                            *
                        </span>
                    )}
                </Label>
                {control}
                {field.hint && (
                    <p
                        id={`${id}-hint`}
                        className="text-xs text-muted-foreground"
                    >
                        {field.hint}
                    </p>
                )}
                <InputError message={error} />
            </div>
        );
    };

    const renderList = (field: Field) => {
        const items = (getPath(values, field.key) as Values[]) ?? [];
        const set = (next: Values[]) => update(field.key, next);
        const blank = Object.fromEntries(
            (field.fields ?? []).map((f) => [f.key, null]),
        );

        return (
            <div key={field.key} className="grid gap-3">
                <InputError message={errors[field.key]} />
                {items.length === 0 && (
                    <p className="text-sm text-muted-foreground">
                        Belum ada {field.item}.
                    </p>
                )}
                <ol className="grid gap-3">
                    {items.map((_, i) => (
                        <li
                            key={i}
                            className="grid gap-3 rounded-md border border-border p-3"
                        >
                            <div className="flex items-center justify-between gap-2">
                                <span className="text-sm font-medium capitalize">
                                    {field.item} {i + 1}
                                </span>
                                <div className="flex gap-1">
                                    <Button
                                        type="button"
                                        variant="ghost"
                                        size="icon"
                                        disabled={i === 0}
                                        aria-label={`Pindahkan ${field.item} ${i + 1} ke atas`}
                                        onClick={() => {
                                            const next = [...items];
                                            [next[i - 1], next[i]] = [
                                                next[i],
                                                next[i - 1],
                                            ];
                                            set(next);
                                        }}
                                    >
                                        <ArrowUp />
                                    </Button>
                                    <Button
                                        type="button"
                                        variant="ghost"
                                        size="icon"
                                        disabled={i === items.length - 1}
                                        aria-label={`Pindahkan ${field.item} ${i + 1} ke bawah`}
                                        onClick={() => {
                                            const next = [...items];
                                            [next[i + 1], next[i]] = [
                                                next[i],
                                                next[i + 1],
                                            ];
                                            set(next);
                                        }}
                                    >
                                        <ArrowDown />
                                    </Button>
                                    <Button
                                        type="button"
                                        variant="ghost"
                                        size="icon"
                                        aria-label={`Hapus ${field.item} ${i + 1}`}
                                        onClick={() =>
                                            set(
                                                items.filter(
                                                    (__, j) => j !== i,
                                                ),
                                            )
                                        }
                                    >
                                        <Trash2 />
                                    </Button>
                                </div>
                            </div>
                            {(field.fields ?? []).map((sub) =>
                                renderInput(
                                    sub,
                                    `${field.key}.${i}.${sub.key}`,
                                    `f-${field.key}-${i}-${sub.key}`,
                                ),
                            )}
                        </li>
                    ))}
                </ol>
                <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="w-fit"
                    disabled={items.length >= (field.max ?? 99)}
                    onClick={() => set([...items, { ...blank }])}
                >
                    <Plus />
                    Tambah {field.item} ({items.length}/{field.max})
                </Button>
            </div>
        );
    };

    const status = currentDraft
        ? `Draf versi ${currentDraft.version} belum dipublikasikan (oleh ${currentDraft.author ?? 'admin'}, ${formatDateTime(currentDraft.updatedAt)}).`
        : published
          ? `Tampil ke tamu: versi ${published.version}, dipublikasikan ${published.publishedBy ?? ''} ${formatDateTime(published.publishedAt)}.`
          : 'Belum pernah dipublikasikan: tamu melihat konten bawaan game.';

    return (
        <>
            <Head title={title} />
            <div className="flex flex-1 flex-col gap-4 p-4 md:p-6">
                <PageHeader
                    title={title}
                    description="Ubah teks dan berkas, simpan sebagai draf, lihat di game sungguhan lewat pratinjau, lalu publikasikan. Setiap versi tersimpan dan bisa dipulihkan."
                />
                <nav
                    aria-label="Bagian konten"
                    className="flex flex-wrap gap-1.5"
                >
                    {Object.entries(sections).map(([key, label]) => (
                        <Link
                            key={key}
                            href={edit(key)}
                            aria-current={key === section ? 'page' : undefined}
                            className={cn(
                                'rounded-md border px-2.5 py-1 text-sm',
                                key === section
                                    ? 'border-primary bg-primary text-primary-foreground'
                                    : 'border-border hover:bg-muted',
                            )}
                        >
                            {label}
                        </Link>
                    ))}
                </nav>

                <div
                    className="sticky top-0 z-10 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-card/95 px-3 py-2 backdrop-blur"
                    role="region"
                    aria-label="Status dan aksi"
                >
                    <p className="text-sm" role="status">
                        {dirty ? (
                            <span className="font-medium text-amber-700 dark:text-amber-300">
                                Ada perubahan belum disimpan.{' '}
                            </span>
                        ) : null}
                        <span className="text-muted-foreground">{status}</span>
                    </p>
                    <div className="flex flex-wrap gap-2">
                        <Button
                            type="button"
                            onClick={save}
                            disabled={!dirty || saving}
                        >
                            {saving ? <Spinner /> : <Save />}
                            Simpan draf
                        </Button>
                        <Button
                            asChild
                            variant="outline"
                            aria-disabled={dirty}
                            className={cn(
                                dirty && 'pointer-events-none opacity-50',
                            )}
                        >
                            <a
                                href={preview().url}
                                target="_blank"
                                rel="noopener"
                                title={
                                    dirty
                                        ? 'Simpan draf dulu agar pratinjau memuat perubahan terbaru.'
                                        : undefined
                                }
                            >
                                <Eye />
                                Pratinjau di game
                            </a>
                        </Button>
                        {currentDraft && !dirty && (
                            <ConfirmAction
                                trigger={
                                    <Button variant="default">
                                        <Send />
                                        Publikasikan
                                    </Button>
                                }
                                title={`Publikasikan ${title}?`}
                                description={`Draf versi ${currentDraft.version} langsung tampil ke semua tamu. Versi sebelumnya tetap tersimpan dan bisa dipulihkan.`}
                                confirmLabel="Publikasikan"
                                action={publish.post(section)}
                                data={{ lockVersion }}
                            />
                        )}
                        {currentDraft && (
                            <ConfirmAction
                                trigger={
                                    <Button variant="ghost">
                                        <Trash2 />
                                        Buang draf
                                    </Button>
                                }
                                title="Buang draf?"
                                description="Perubahan yang belum dipublikasikan dihapus dari draf. Versi yang tampil ke tamu tidak berubah."
                                confirmLabel="Buang draf"
                                destructive
                                action={discard.delete(section)}
                                data={{ lockVersion }}
                            />
                        )}
                    </div>
                    <div className="w-full">
                        <InputError message={errors.lockVersion} />
                        <InputError message={errors.content} />
                    </div>
                </div>

                <div className="grid gap-4 xl:grid-cols-[1fr_20rem]">
                    <div className="space-y-4">
                        {Object.entries(groups).map(([group, list]) => (
                            <section
                                key={group}
                                className="rounded-lg border border-border bg-card"
                            >
                                <h2 className="border-b border-border px-4 py-2.5 text-sm font-semibold">
                                    {group}
                                </h2>
                                <div className="grid gap-4 p-4">
                                    {list.map((f) =>
                                        f.type === 'list'
                                            ? renderList(f)
                                            : renderInput(
                                                  f,
                                                  f.key,
                                                  `f-${f.key}`,
                                              ),
                                    )}
                                </div>
                            </section>
                        ))}
                    </div>

                    <section className="h-fit rounded-lg border border-border bg-card">
                        <h2 className="flex items-center gap-2 border-b border-border px-4 py-2.5 text-sm font-semibold">
                            <History
                                className="size-4 text-muted-foreground"
                                aria-hidden="true"
                            />
                            Riwayat publikasi
                        </h2>
                        {revisions.length === 0 ? (
                            <p className="px-4 py-3 text-sm text-muted-foreground">
                                Belum ada versi yang dipublikasikan.
                            </p>
                        ) : (
                            <ol className="divide-y divide-border">
                                {revisions.map((r) => (
                                    <li
                                        key={r.id}
                                        className="flex items-start justify-between gap-2 px-4 py-2.5 text-sm"
                                    >
                                        <div className="min-w-0">
                                            <p className="font-medium">
                                                Versi {r.version}
                                                {r.state === 'published' &&
                                                    ' · tampil'}
                                            </p>
                                            <p className="text-xs text-muted-foreground">
                                                {r.publishedBy},{' '}
                                                {formatDateTime(r.publishedAt)}
                                                {r.restoredFrom &&
                                                    ` · dari versi ${r.restoredFrom}`}
                                            </p>
                                        </div>
                                        {r.state !== 'published' && (
                                            <ConfirmAction
                                                trigger={
                                                    <Button
                                                        variant="ghost"
                                                        size="sm"
                                                        aria-label={`Pulihkan versi ${r.version}`}
                                                    >
                                                        Pulihkan
                                                    </Button>
                                                }
                                                title={`Pulihkan versi ${r.version}?`}
                                                description="Isi versi ini dipublikasikan sebagai versi baru dan langsung tampil ke tamu. Draf yang sedang dikerjakan tidak berubah."
                                                confirmLabel="Pulihkan & publikasikan"
                                                action={restore.post({
                                                    section,
                                                    revision: r.id,
                                                })}
                                                data={{ lockVersion }}
                                            />
                                        )}
                                    </li>
                                ))}
                            </ol>
                        )}
                    </section>
                </div>
            </div>
        </>
    );
}

ContentEdit.layout = {
    breadcrumbs: [{ title: 'Konten Undangan', href: '#' }],
};
