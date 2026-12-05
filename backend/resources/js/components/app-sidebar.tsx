import { Link } from '@inertiajs/react';
import {
    BookOpen,
    CalendarDays,
    ClipboardCheck,
    FileDown,
    Gamepad2,
    Gift,
    HardDrive,
    Heart,
    Images,
    Landmark,
    LayoutDashboard,
    MessageSquareHeart,
    Mic,
    Music,
    QrCode,
    ReceiptText,
    ScrollText,
    Settings,
    ShieldCheck,
    Users,
    Video,
} from 'lucide-react';
import AppLogo from '@/components/app-logo';
import { NavMain } from '@/components/nav-main';
import { NavUser } from '@/components/nav-user';
import {
    Sidebar,
    SidebarContent,
    SidebarFooter,
    SidebarHeader,
    SidebarMenu,
    SidebarMenuButton,
    SidebarMenuItem,
} from '@/components/ui/sidebar';
import { dashboard } from '@/routes';
import { index as auditLog } from '@/routes/audit-log';
import { edit as contentEdit } from '@/routes/content';
import { index as giftEvents } from '@/routes/gift-events';
import { index as giftsIndex } from '@/routes/gifts';
import { index as guests } from '@/routes/guests';
import { index as reports } from '@/routes/reports';
import { index as rsvps } from '@/routes/rsvps';
import { edit as security } from '@/routes/security';
import { edit as weddingSettings } from '@/routes/wedding-settings';
import { index as memoriesIndex } from '@/routes/memories';
import { index as payouts } from '@/routes/payouts';
import type { NavGroup } from '@/types';

// Only features that work today are links; the rest are disabled with their phase (ROADMAP.md).
const navGroups: NavGroup[] = [
    {
        label: 'Utama',
        items: [
            {
                title: 'Overview',
                href: dashboard(),
                icon: LayoutDashboard,
                exact: true,
            },
            { title: 'Data Tamu', href: guests(), icon: Users },
            { title: 'RSVP', href: rsvps(), icon: ClipboardCheck },
            { title: 'Check-in', icon: QrCode, phase: 'Opsi' },
        ],
    },
    {
        label: 'Keuangan',
        items: [
            { title: 'Wedding Gift', href: giftsIndex(), icon: Gift },
            {
                title: 'Riwayat Transaksi',
                href: giftEvents(),
                icon: ReceiptText,
            },
            { title: 'Pencairan Dana', href: payouts(), icon: Landmark },
        ],
    },
    {
        label: 'Kenangan',
        items: [
            {
                title: 'Ucapan',
                href: memoriesIndex('text'),
                icon: MessageSquareHeart,
            },
            { title: 'Voice Note', href: memoriesIndex('audio'), icon: Mic },
            { title: 'Video', href: memoriesIndex('video'), icon: Video },
        ],
    },
    {
        label: 'Konten Undangan',
        items: [
            {
                title: 'Profil Pengantin',
                href: contentEdit('couple'),
                icon: Heart,
            },
            {
                title: 'Jadwal Acara',
                href: contentEdit('event'),
                icon: CalendarDays,
            },
            { title: 'Galeri', href: contentEdit('gallery'), icon: Images },
            { title: 'Kisah Kami', href: contentEdit('story'), icon: BookOpen },
            {
                title: 'Audio & Sambutan',
                href: contentEdit('audio'),
                icon: Music,
            },
            {
                title: 'Pengaturan Game',
                href: contentEdit('game'),
                icon: Gamepad2,
            },
        ],
    },
    {
        label: 'Sistem',
        items: [
            { title: 'Laporan & Export', href: reports(), icon: FileDown },
            { title: 'Pengaturan', href: weddingSettings(), icon: Settings },
            { title: 'Keamanan', href: security(), icon: ShieldCheck },
            { title: 'Audit Log', href: auditLog(), icon: ScrollText },
            { title: 'Storage & Backup', icon: HardDrive, phase: 'P7' },
        ],
    },
];

export function AppSidebar() {
    return (
        <Sidebar collapsible="icon" variant="inset">
            <SidebarHeader>
                <SidebarMenu>
                    <SidebarMenuItem>
                        <SidebarMenuButton size="lg" asChild>
                            <Link href={dashboard()} prefetch>
                                <AppLogo />
                            </Link>
                        </SidebarMenuButton>
                    </SidebarMenuItem>
                </SidebarMenu>
            </SidebarHeader>

            <SidebarContent>
                <NavMain groups={navGroups} />
            </SidebarContent>

            <SidebarFooter>
                <NavUser />
            </SidebarFooter>
        </Sidebar>
    );
}
