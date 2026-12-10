import type { AppRole } from '@/lib/types';

export const ROLE_LABELS: Record<AppRole, string> = {
  super_admin: 'Super Admin',
  lottery_manager: 'Lottery Manager',
  finance_manager: 'Finance Manager',
  support_manager: 'Support Manager',
  content_manager: 'Content Manager',
};

/** Mirrors public.has_role(): super_admin passes every check. */
export function hasRole(userRoles: AppRole[], required: AppRole[]) {
  return userRoles.includes('super_admin') || required.some((r) => userRoles.includes(r));
}

export type AdminArea =
  | 'dashboard' | 'lotteries' | 'draws' | 'competitions' | 'prizes' | 'winners' | 'claims'
  | 'payments' | 'cashback' | 'rewards' | 'users' | 'support' | 'content' | 'settings' | 'audit';

export const AREA_ROLES: Record<AdminArea, AppRole[]> = {
  dashboard: ['lottery_manager', 'finance_manager', 'support_manager', 'content_manager'],
  lotteries: ['lottery_manager'],
  draws: ['lottery_manager'],
  competitions: ['lottery_manager'],
  prizes: ['lottery_manager'],
  winners: ['lottery_manager', 'support_manager'],
  claims: ['support_manager', 'finance_manager'],
  payments: ['finance_manager'],
  cashback: ['finance_manager'],
  rewards: ['finance_manager'],
  users: ['support_manager'],
  support: ['support_manager'],
  content: ['content_manager'],
  settings: ['super_admin'],
  audit: ['super_admin'],
};
