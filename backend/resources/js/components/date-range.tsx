import { Input } from '@/components/ui/input';

/** From/to calendar days (Asia/Jakarta). Full width on phones so both inputs stay inside the toolbar. */
export function DateRange({
    label,
    from,
    to,
    onChange,
}: {
    label: string;
    from?: string;
    to?: string;
    onChange: (changes: { from?: string; to?: string }) => void;
}) {
    return (
        <fieldset className="flex w-full min-w-0 items-center gap-1.5 text-sm text-muted-foreground sm:w-auto">
            <legend className="sr-only">{label}</legend>
            <span aria-hidden="true">{label}</span>
            <Input
                type="date"
                aria-label={`${label} dari tanggal`}
                value={from ?? ''}
                onChange={(e) => onChange({ from: e.target.value })}
                className="h-9 min-w-0 flex-1 sm:w-[9.5rem] sm:flex-none"
            />
            <span aria-hidden="true">–</span>
            <Input
                type="date"
                aria-label={`${label} sampai tanggal`}
                value={to ?? ''}
                min={from}
                onChange={(e) => onChange({ to: e.target.value })}
                className="h-9 min-w-0 flex-1 sm:w-[9.5rem] sm:flex-none"
            />
        </fieldset>
    );
}
