import { Link } from '@inertiajs/react';
import {
    SidebarGroup,
    SidebarGroupLabel,
    SidebarMenu,
    SidebarMenuBadge,
    SidebarMenuButton,
    SidebarMenuItem,
} from '@/components/ui/sidebar';
import { useCurrentUrl } from '@/hooks/use-current-url';
import type { NavGroup, NavItem, PlannedNavItem } from '@/types';

function isPlanned(item: NavItem | PlannedNavItem): item is PlannedNavItem {
    return 'phase' in item;
}

export function NavMain({ groups }: { groups: NavGroup[] }) {
    const { isCurrentUrl } = useCurrentUrl();

    return (
        <>
            {groups.map((group) => (
                <SidebarGroup key={group.label} className="px-2 py-1">
                    <SidebarGroupLabel>{group.label}</SidebarGroupLabel>
                    <SidebarMenu>
                        {group.items.map((item) =>
                            isPlanned(item) ? (
                                <SidebarMenuItem key={item.title}>
                                    <SidebarMenuButton
                                        aria-disabled="true"
                                        className="cursor-not-allowed opacity-55 hover:bg-transparent"
                                        tooltip={{
                                            children: `${item.title} — dikerjakan di Phase ${item.phase}`,
                                        }}
                                    >
                                        <item.icon />
                                        <span>{item.title}</span>
                                    </SidebarMenuButton>
                                    <SidebarMenuBadge className="text-[10px] font-normal text-muted-foreground">
                                        P{item.phase}
                                    </SidebarMenuBadge>
                                </SidebarMenuItem>
                            ) : (
                                <SidebarMenuItem key={item.title}>
                                    <SidebarMenuButton
                                        asChild
                                        isActive={isCurrentUrl(item.href)}
                                        tooltip={{ children: item.title }}
                                    >
                                        <Link href={item.href} prefetch>
                                            {item.icon && <item.icon />}
                                            <span>{item.title}</span>
                                        </Link>
                                    </SidebarMenuButton>
                                </SidebarMenuItem>
                            ),
                        )}
                    </SidebarMenu>
                </SidebarGroup>
            ))}
        </>
    );
}
