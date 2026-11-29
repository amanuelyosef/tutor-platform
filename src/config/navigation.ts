import {
  AlertTriangle,
  Award,
  BookMarked,
  BookOpen,
  Calendar,
  CalendarDays,
  ClipboardCheck,
  Inbox,
  LayoutDashboard,
  MessageSquare,
  Scale,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  TrendingUp,
  UserCheck,
  Users,
  type LucideIcon,
} from 'lucide-react';
import type { UserRole } from '@/types/rbac';

export interface NavItemConfig {
  label: string;
  mobileLabel: string;
  to: string;
  icon: LucideIcon;
  phaseTag?: 'P2' | 'P3' | 'P4' | 'P5';
  mobilePrimary?: boolean;
}

export const ROLE_NAV_ITEMS: Record<UserRole, NavItemConfig[]> = {
  PARENT: [
    {
      label: 'Dashboard',
      mobileLabel: 'Home',
      to: '/parent/dashboard',
      icon: LayoutDashboard,
      mobilePrimary: true,
    },
    {
      label: 'My Children',
      mobileLabel: 'Children',
      to: '/parent/children',
      icon: Users,
      mobilePrimary: true,
    },
    {
      label: 'Find Verified Tutors',
      mobileLabel: 'Discover',
      to: '/parent/discover',
      icon: Search,
      mobilePrimary: true,
    },
    {
      label: 'Bookings & Lessons',
      mobileLabel: 'Lessons',
      to: '/parent/bookings',
      icon: Calendar,
      mobilePrimary: true,
    },
    {
      label: 'Progress & Feedback',
      mobileLabel: 'Progress',
      to: '/parent/progress',
      icon: TrendingUp,
      phaseTag: 'P4',
      mobilePrimary: true,
    },
    {
      label: 'Messages & Alerts',
      mobileLabel: 'Messages',
      to: '/parent/messages',
      icon: MessageSquare,
      phaseTag: 'P5',
    },
  ],
  TUTOR: [
    {
      label: 'Dashboard',
      mobileLabel: 'Home',
      to: '/tutor/dashboard',
      icon: LayoutDashboard,
      mobilePrimary: true,
    },
    {
      label: 'Profile & Credentials',
      mobileLabel: 'Profile',
      to: '/tutor/profile',
      icon: UserCheck,
      mobilePrimary: true,
    },
    {
      label: 'Booking Requests',
      mobileLabel: 'Requests',
      to: '/tutor/requests',
      icon: Inbox,
      mobilePrimary: true,
    },
    {
      label: 'My Schedule',
      mobileLabel: 'Schedule',
      to: '/tutor/schedule',
      icon: CalendarDays,
      mobilePrimary: true,
    },
    {
      label: 'Progress Reports',
      mobileLabel: 'Reports',
      to: '/tutor/reports',
      icon: ClipboardCheck,
      phaseTag: 'P4',
    },
    {
      label: 'Score & Reviews',
      mobileLabel: 'Score',
      to: '/tutor/performance',
      icon: Award,
      phaseTag: 'P4',
    },
    {
      label: 'Messages',
      mobileLabel: 'Messages',
      to: '/tutor/messages',
      icon: MessageSquare,
      phaseTag: 'P5',
    },
  ],
  STUDENT: [
    {
      label: 'Learning Home',
      mobileLabel: 'Home',
      to: '/student/dashboard',
      icon: LayoutDashboard,
      mobilePrimary: true,
    },
    {
      label: 'My Schedule',
      mobileLabel: 'Schedule',
      to: '/student/schedule',
      icon: Calendar,
      mobilePrimary: true,
    },
    {
      label: 'My Progress',
      mobileLabel: 'Progress',
      to: '/student/progress',
      icon: TrendingUp,
      phaseTag: 'P4',
      mobilePrimary: true,
    },
    {
      label: 'Materials & Updates',
      mobileLabel: 'Materials',
      to: '/student/materials',
      icon: BookOpen,
      phaseTag: 'P5',
      mobilePrimary: true,
    },
  ],
  ADMIN: [
    {
      label: 'Platform Overview',
      mobileLabel: 'Overview',
      to: '/admin/dashboard',
      icon: LayoutDashboard,
      mobilePrimary: true,
    },
    {
      label: 'Tutor Verifications',
      mobileLabel: 'Verify',
      to: '/admin/verifications',
      icon: ShieldCheck,
      mobilePrimary: true,
    },
    {
      label: 'Curricula & Subjects',
      mobileLabel: 'Curricula',
      to: '/admin/curricula',
      icon: BookMarked,
      mobilePrimary: true,
    },
    {
      label: 'Bookings & Disputes',
      mobileLabel: 'Bookings',
      to: '/admin/bookings',
      icon: Scale,
    },
    {
      label: 'Ranking & Moderation',
      mobileLabel: 'Ranking',
      to: '/admin/ranking',
      icon: SlidersHorizontal,
      phaseTag: 'P4',
      mobilePrimary: true,
    },
    {
      label: 'Safety & Audit Logs',
      mobileLabel: 'Safety',
      to: '/admin/safety',
      icon: AlertTriangle,
      phaseTag: 'P5',
    },
  ],
};
