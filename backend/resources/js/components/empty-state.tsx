import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';

export function EmptyState({
    icon: Icon,
    title,
    children,
}: {
    icon: LucideIcon;
    title: string;
    children?: ReactNode;
}) {
    return (
        <div className="flex flex-col items-center gap-2 px-6 py-12 text-center">
            <span className="flex size-10 items-center justify-center rounded-full bg-muted">
                <Icon
                    className="size-5 text-muted-foreground"
                    aria-hidden="true"
                />
            </span>
            <p className="text-sm font-medium">{title}</p>
            {children && (
                <div className="max-w-sm text-sm text-muted-foreground">
                    {children}
                </div>
            )}
        </div>
    );
}
