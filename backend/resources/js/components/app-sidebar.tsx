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
import { edit as security } from '@/routes/security';
import type { NavGroup } from '@/types';

// Phase numbers follow docs/wedding/ROADMAP.md; planned entries are disabled, not links.
const navGroups: NavGroup[] = [
    {
        label: 'Ringkasan',
        items: [
            { title: 'Overview', href: dashboard(), icon: LayoutDashboard },
        ],
    },
    {
        label: 'Tamu',
        items: [
            { title: 'Data Tamu', icon: Users, phase: 2 },
            { title: 'RSVP', icon: ClipboardCheck, phase: 2 },
            { title: 'Check-in', icon: QrCode, phase: 2 },
        ],
    },
    {
        label: 'Hadiah',
        items: [
            { title: 'Wedding Gift', icon: Gift, phase: 5 },
            { title: 'Riwayat Transaksi', icon: ReceiptText, phase: 5 },
            { title: 'Pencairan Dana', icon: Landmark, phase: 5 },
        ],
    },
    {
        label: 'Kenangan',
        items: [
            { title: 'Ucapan', icon: MessageSquareHeart, phase: 4 },
            { title: 'Voice Note', icon: Mic, phase: 4 },
            { title: 'Video', icon: Video, phase: 4 },
        ],
    },
    {
        label: 'Konten',
        items: [
            { title: 'Profil Pengantin', icon: Heart, phase: 6 },
            { title: 'Jadwal Acara', icon: CalendarDays, phase: 6 },
            { title: 'Galeri', icon: Images, phase: 6 },
            { title: 'Kisah Kami', icon: BookOpen, phase: 6 },
            { title: 'Audio & Musik', icon: Music, phase: 6 },
            { title: 'Pengaturan Game', icon: Gamepad2, phase: 6 },
        ],
    },
    {
        label: 'Sistem',
        items: [
            { title: 'Laporan & Export', icon: FileDown, phase: 2 },
            { title: 'Pengaturan', icon: Settings, phase: 2 },
            { title: 'Keamanan', href: security(), icon: ShieldCheck },
            { title: 'Audit Log', href: auditLog(), icon: ScrollText },
            { title: 'Storage & Backup', icon: HardDrive, phase: 7 },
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
