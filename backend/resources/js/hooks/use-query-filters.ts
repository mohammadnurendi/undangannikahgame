import { router } from '@inertiajs/react';
import { useCallback } from 'react';

export type Filters = Record<string, string | number | boolean | undefined>;

/** Applies list filters through the URL (server-side filtering), resetting to page 1. */
export function useQueryFilters(url: string, current: Filters) {
    return useCallback(
        (changes: Filters, options: { replace?: boolean } = {}) => {
            const next: Filters = { ...current, ...changes };
            delete next.page;
            const query = Object.fromEntries(
                Object.entries(next).filter(
                    ([, v]) => v !== undefined && v !== '' && v !== false,
                ),
            );
            router.get(url, query, {
                preserveState: true,
                preserveScroll: true,
                replace: options.replace ?? false,
            });
        },
        [url, current],
    );
}
