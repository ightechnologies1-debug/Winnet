import 'server-only';
import { cache } from 'react';
import { redirect, notFound } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { isSupabaseConfigured } from '@/lib/env';
import { AREA_ROLES, hasRole, type AdminArea } from '@/lib/rbac';
import type { AppRole, Profile } from '@/lib/types';

export const getViewer = cache(async () => {
  if (!isSupabaseConfigured()) return { supabase: null, user: null, profile: null as Profile | null, roles: [] as AppRole[] };
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { supabase, user: null, profile: null as Profile | null, roles: [] as AppRole[] };
  const [{ data: profile }, { data: roleRows }] = await Promise.all([
    supabase.from('profiles').select('*').eq('id', user.id).maybeSingle(),
    supabase.from('user_roles').select('role').eq('user_id', user.id),
  ]);
  return {
    supabase,
    user,
    profile: (profile as Profile | null) ?? null,
    roles: ((roleRows ?? []) as { role: AppRole }[]).map((r) => r.role),
  };
});

export async function requireUser(next = '/dashboard') {
  const v = await getViewer();
  if (!v.user || !v.supabase) redirect(`/login?next=${encodeURIComponent(next)}`);
  return { ...v, user: v.user, supabase: v.supabase };
}

export async function requireStaff(area: AdminArea) {
  const v = await requireUser('/admin');
  if (!v.roles.length || !hasRole(v.roles, AREA_ROLES[area])) notFound();
  return v;
}

export const isStaff = (roles: AppRole[]) => roles.length > 0;
