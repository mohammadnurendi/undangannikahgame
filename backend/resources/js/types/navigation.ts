import type { InertiaLinkProps } from '@inertiajs/react';
import type { LucideIcon } from 'lucide-react';

export type BreadcrumbItem = {
    title: string;
    href: NonNullable<InertiaLinkProps['href']>;
};

export type NavItem = {
    title: string;
    href: NonNullable<InertiaLinkProps['href']>;
    icon?: LucideIcon | null;
    isActive?: boolean;
    /** Highlight only on this exact URL (e.g. Overview at /admin), not on child pages. */
    exact?: boolean;
};

/** A menu entry whose feature is planned for a later phase: shown disabled, never as a link. */
export type PlannedNavItem = {
    title: string;
    icon: LucideIcon;
    /** Short badge, e.g. "P4"; the tooltip explains when it arrives. */
    phase: string;
};

export type NavGroup = {
    label: string;
    items: Array<NavItem | PlannedNavItem>;
};
