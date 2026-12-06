export type UserRole = 'PARENT' | 'STUDENT' | 'TUTOR' | 'ADMIN';

export type Permission =
  | 'student:create_own'
  | 'student:read_own_children'
  | 'student:update_own_children'
  | 'student:read_self'
  | 'student:read_assigned'
  | 'student:audit_all'
  | 'tutor:read_verified'
  | 'tutor:read_assigned'
  | 'tutor:manage_own_profile'
  | 'tutor:verify_admin'
  | 'discovery:search_tutors'
  | 'discovery:view_all_tutors'
  | 'booking:create_cancel'
  | 'booking:view_schedule'
  | 'booking:respond_request'
  | 'booking:override_admin'
  | 'lesson:confirm_view'
  | 'lesson:view_materials'
  | 'lesson:complete_attendance'
  | 'lesson:audit_disputes'
  | 'progress:read_child'
  | 'progress:read_student_view'
  | 'progress:write_assigned'
  | 'progress:audit_compliance'
  | 'feedback:submit_edit'
  | 'feedback:read_aggregated'
  | 'feedback:moderate_admin'
  | 'ranking:view_public_badges'
  | 'ranking:view_own_breakdown'
  | 'ranking:configure_audit'
  | 'config:select_catalog'
  | 'config:manage_taxonomy';

export const ROLE_HOME_PATH: Record<UserRole, string> = {
  PARENT: '/parent/dashboard',
  STUDENT: '/student/dashboard',
  TUTOR: '/tutor/dashboard',
  ADMIN: '/admin/dashboard',
};

export const ROLE_PORTAL_PREFIX: Record<UserRole, string> = {
  PARENT: '/parent/',
  STUDENT: '/student/',
  TUTOR: '/tutor/',
  ADMIN: '/admin/',
};

export interface AuthRedirectState {
  from?: { pathname?: string };
  selectedTutorName?: string;
}

export function resolvePostAuthDestination(role: UserRole, fromPath?: string): string {
  if (fromPath && fromPath.startsWith(ROLE_PORTAL_PREFIX[role])) {
    return fromPath;
  }
  return ROLE_HOME_PATH[role];
}

export interface RoleMetadata {
  role: UserRole;
  label: string;
  portalTitle: string;
  description: string;
  selfRegisterAllowed: boolean;
  accentHex: string;
  accentBgHex: string;
  badgeClasses: string;
}

export const ROLE_METADATA: Record<UserRole, RoleMetadata> = {
  PARENT: {
    role: 'PARENT',
    label: 'Parent',
    portalTitle: 'Parent Portal',
    description: 'Manage child profiles, discover verified tutors, book lessons, and monitor progress.',
    selfRegisterAllowed: true,
    accentHex: '#0F4C5C',
    accentBgHex: '#E6F2F5',
    badgeClasses: 'bg-[#E6F2F5] text-[#0F4C5C] border-[#0F4C5C]/20',
  },
  TUTOR: {
    role: 'TUTOR',
    label: 'Tutor',
    portalTitle: 'Tutor Portal',
    description: 'Submit credentials for verification, manage requests, teach sessions, and log progress.',
    selfRegisterAllowed: true,
    accentHex: '#3730A3',
    accentBgHex: '#EEF2FF',
    badgeClasses: 'bg-[#EEF2FF] text-[#3730A3] border-[#3730A3]/20',
  },
  STUDENT: {
    role: 'STUDENT',
    label: 'Student',
    portalTitle: 'Student Space',
    description: 'Parent-supervised learning space to view schedules, materials, and milestones.',
    selfRegisterAllowed: false,
    accentHex: '#047857',
    accentBgHex: '#ECFDF5',
    badgeClasses: 'bg-[#ECFDF5] text-[#047857] border-[#047857]/20',
  },
  ADMIN: {
    role: 'ADMIN',
    label: 'Admin',
    portalTitle: 'Admin Console',
    description: 'Verify tutor credentials, manage curricula, moderate reviews, and govern platform settings.',
    selfRegisterAllowed: false,
    accentHex: '#334155',
    accentBgHex: '#F1F5F9',
    badgeClasses: 'bg-[#F1F5F9] text-[#334155] border-[#334155]/20',
  },
};

export const ROLE_CAPABILITIES: Record<UserRole, readonly Permission[]> = {
  PARENT: [
    'student:create_own',
    'student:read_own_children',
    'student:update_own_children',
    'tutor:read_verified',
    'discovery:search_tutors',
    'booking:create_cancel',
    'lesson:confirm_view',
    'progress:read_child',
    'feedback:submit_edit',
    'ranking:view_public_badges',
  ],
  STUDENT: [
    'student:read_self',
    'tutor:read_assigned',
    'booking:view_schedule',
    'lesson:view_materials',
    'progress:read_student_view',
  ],
  TUTOR: [
    'student:read_assigned',
    'tutor:manage_own_profile',
    'booking:respond_request',
    'lesson:complete_attendance',
    'progress:write_assigned',
    'feedback:read_aggregated',
    'ranking:view_own_breakdown',
    'config:select_catalog',
  ],
  ADMIN: [
    'student:audit_all',
    'tutor:verify_admin',
    'discovery:view_all_tutors',
    'booking:override_admin',
    'lesson:audit_disputes',
    'progress:audit_compliance',
    'feedback:moderate_admin',
    'ranking:configure_audit',
    'config:manage_taxonomy',
  ],
};

export function hasPermission(role: UserRole, permission: Permission): boolean {
  return ROLE_CAPABILITIES[role].includes(permission);
}
