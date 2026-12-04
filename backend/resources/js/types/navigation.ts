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
};

/** A menu entry whose feature is planned for a later phase: shown disabled, never as a link. */
export type PlannedNavItem = {
    title: string;
    icon: LucideIcon;
    phase: number;
};

export type NavGroup = {
    label: string;
    items: Array<NavItem | PlannedNavItem>;
};
