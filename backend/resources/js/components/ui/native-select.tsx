import * as React from 'react';
import { cn } from '@/lib/utils';

/** Native <select> styled like the shadcn input: light, keyboard and screen-reader friendly, native picker on phones. */
function NativeSelect({ className, ...props }: React.ComponentProps<'select'>) {
    return (
        <select
            data-slot="native-select"
            className={cn(
                'h-9 rounded-md border border-input bg-transparent px-2.5 text-sm shadow-xs outline-none',
                'focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:opacity-50 dark:bg-input/30',
                className,
            )}
            {...props}
        />
    );
}

export { NativeSelect };
