import { cn } from '@/lib/utils';

/** The chosen game character, shown as a neutral initial chip (game art is not loaded in the dashboard). */
export function GuestAvatar({
    name,
    avatar,
    className,
}: {
    name: string;
    avatar: string;
    className?: string;
}) {
    const initial =
        Array.from(
            name.trim().replace(/^[^\p{L}\p{N}]+/u, ''),
        )[0]?.toUpperCase() ?? '?';

    return (
        <span
            className={cn(
                'inline-flex size-8 shrink-0 items-center justify-center rounded-full text-xs font-semibold',
                avatar === 'female'
                    ? 'bg-rose-500/12 text-rose-800 dark:text-rose-200'
                    : 'bg-sky-500/12 text-sky-800 dark:text-sky-200',
                className,
            )}
            title={
                avatar === 'female'
                    ? 'Karakter perempuan'
                    : 'Karakter laki-laki'
            }
            aria-hidden="true"
        >
            {initial}
        </span>
    );
}
