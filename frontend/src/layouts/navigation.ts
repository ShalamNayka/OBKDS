import {
  Bell,
  Bot,
  ClipboardCheck,
  Compass,
  FileText,
  Gauge,
  GitCompareArrows,
  History,
  Inbox,
  LayoutDashboard,
  Network,
  Plug,
  Settings,
  TriangleAlert,
  Users,
  type LucideIcon,
} from 'lucide-react';
import type { Role } from '@/types';

export interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  minRole?: Role;
}

export interface NavGroup {
  title: string;
  items: NavItem[];
}

export const NAV_GROUPS: NavGroup[] = [
  {
    title: 'Overview',
    items: [
      { to: '/app/dashboard', label: 'Dashboard', icon: LayoutDashboard },
      { to: '/app/documents', label: 'Documents', icon: FileText },
      { to: '/app/integrations', label: 'Integrations', icon: Plug },
      { to: '/app/knowledge', label: 'Knowledge Explorer', icon: Compass },
      { to: '/app/assistant', label: 'AI Knowledge Assistant', icon: Bot },
    ],
  },
  {
    title: 'Detection',
    items: [
      { to: '/app/outdated', label: 'Outdated Information', icon: TriangleAlert },
      { to: '/app/conflicts', label: 'Conflict Detection', icon: GitCompareArrows },
      { to: '/app/dependencies', label: 'Dependency Mapping', icon: Network },
      { to: '/app/risk', label: 'Risk Analysis', icon: Gauge },
      { to: '/app/actions', label: 'Corrective Actions', icon: ClipboardCheck },
    ],
  },
  {
    title: 'Administration',
    items: [
      { to: '/app/notifications', label: 'Notifications', icon: Bell },
      { to: '/app/audit-logs', label: 'Audit Logs', icon: History, minRole: 'manager' },
      { to: '/app/users', label: 'User Management', icon: Users, minRole: 'admin' },
      { to: '/app/demo-requests', label: 'Demo Requests', icon: Inbox, minRole: 'manager' },
      { to: '/app/settings', label: 'Settings', icon: Settings },
    ],
  },
];

/** Labels for breadcrumbs, keyed by URL segment. */
export const SEGMENT_LABELS: Record<string, string> = Object.fromEntries(
  NAV_GROUPS.flatMap((g) => g.items).map((i) => [i.to.split('/').pop() ?? '', i.label]),
);
