import { Download } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';

/** Plain links (not Inertia visits) so the browser downloads the streamed CSV. Exports ask for a recent password confirmation. */
export function ExportMenu({
    url,
    query = {},
    label = 'Export CSV',
}: {
    url: string;
    query?: Record<string, unknown>;
    label?: string;
}) {
    const href = (delimiter: string) => {
        const params = new URLSearchParams();
        Object.entries({ ...query, delimiter }).forEach(([k, v]) => {
            if (
                v !== undefined &&
                v !== null &&
                v !== '' &&
                k !== 'page' &&
                k !== 'per_page'
            ) {
                params.set(k, String(v));
            }
        });

        return `${url}?${params.toString()}`;
    };

    return (
        <DropdownMenu>
            <DropdownMenuTrigger asChild>
                <Button variant="outline" size="sm">
                    <Download />
                    {label}
                </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-64">
                <DropdownMenuLabel className="text-xs font-normal text-muted-foreground">
                    Mengikuti filter yang aktif. Unduhan dicatat di audit log.
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem asChild>
                    <a href={href('comma')}>CSV · pemisah koma</a>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                    <a href={href('semicolon')}>
                        CSV · titik koma (Excel Indonesia)
                    </a>
                </DropdownMenuItem>
            </DropdownMenuContent>
        </DropdownMenu>
    );
}
