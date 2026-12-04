import { Search, X } from 'lucide-react';
import type { ReactNode } from 'react';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

/** Search box (debounced, server-side) plus filter controls and a clear-all action. */
export function FilterToolbar({
    search,
    onSearch,
    placeholder,
    activeCount,
    onClear,
    children,
}: {
    search: string;
    onSearch: (value: string) => void;
    placeholder: string;
    activeCount: number;
    onClear: () => void;
    children?: ReactNode;
}) {
    const [value, setValue] = useState(search);

    useEffect(() => setValue(search), [search]);
    useEffect(() => {
        if (value === search) {
            return;
        }
        const timer = window.setTimeout(() => onSearch(value), 350);

        return () => window.clearTimeout(timer);
    }, [value, search, onSearch]);

    return (
        <div className="flex flex-col gap-2 rounded-lg border border-border bg-card p-2 lg:flex-row lg:flex-wrap lg:items-center">
            <div className="relative min-w-0 lg:w-72">
                <Search
                    className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground"
                    aria-hidden="true"
                />
                <Input
                    type="search"
                    value={value}
                    onChange={(e) => setValue(e.target.value)}
                    placeholder={placeholder}
                    aria-label={placeholder}
                    className="h-9 pl-8"
                    maxLength={100}
                />
            </div>
            <div className="flex flex-wrap items-center gap-2">{children}</div>
            {activeCount > 0 && (
                <Button
                    variant="ghost"
                    size="sm"
                    onClick={onClear}
                    className="lg:ml-auto"
                >
                    <X />
                    Hapus filter ({activeCount})
                </Button>
            )}
        </div>
    );
}
