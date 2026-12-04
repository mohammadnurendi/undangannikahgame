import { Link } from '@inertiajs/react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { NativeSelect } from '@/components/ui/native-select';
import { numberFormat } from '@/lib/format';
import type { Paginated } from '@/lib/labels';

export function DataPagination<T>({
    page,
    onPerPage,
    label,
}: {
    page: Paginated<T>;
    onPerPage: (perPage: number) => void;
    label: string;
}) {
    return (
        <nav
            className="flex flex-wrap items-center justify-between gap-3 text-sm"
            aria-label={`Halaman ${label}`}
        >
            <p className="text-muted-foreground tabular-nums">
                {page.total === 0
                    ? `0 ${label}`
                    : `${numberFormat.format(page.from ?? 0)}–${numberFormat.format(page.to ?? 0)} dari ${numberFormat.format(page.total)} ${label}`}
            </p>
            <div className="flex items-center gap-2">
                <label className="flex items-center gap-2 text-muted-foreground">
                    <span className="hidden sm:inline">Per halaman</span>
                    <NativeSelect
                        value={page.per_page}
                        onChange={(e) => onPerPage(Number(e.target.value))}
                        aria-label="Baris per halaman"
                    >
                        {[10, 25, 50, 100].map((n) => (
                            <option key={n} value={n}>
                                {n}
                            </option>
                        ))}
                    </NativeSelect>
                </label>
                <span className="px-1 text-muted-foreground tabular-nums">
                    {page.current_page}/{Math.max(1, page.last_page)}
                </span>
                <Button
                    variant="outline"
                    size="icon"
                    asChild={page.prev_page_url !== null}
                    disabled={page.prev_page_url === null}
                    aria-label="Halaman sebelumnya"
                >
                    {page.prev_page_url ? (
                        <Link
                            href={page.prev_page_url}
                            preserveScroll
                            preserveState
                        >
                            <ChevronLeft />
                        </Link>
                    ) : (
                        <ChevronLeft />
                    )}
                </Button>
                <Button
                    variant="outline"
                    size="icon"
                    asChild={page.next_page_url !== null}
                    disabled={page.next_page_url === null}
                    aria-label="Halaman berikutnya"
                >
                    {page.next_page_url ? (
                        <Link
                            href={page.next_page_url}
                            preserveScroll
                            preserveState
                        >
                            <ChevronRight />
                        </Link>
                    ) : (
                        <ChevronRight />
                    )}
                </Button>
            </div>
        </nav>
    );
}
