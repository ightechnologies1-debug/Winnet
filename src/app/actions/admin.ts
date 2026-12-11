'use server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { getViewer } from '@/lib/auth';
import { getResource, type FieldDef } from '@/lib/admin/resources';
import { hasRole } from '@/lib/rbac';
import { friendlyError, type ActionResult } from '@/lib/errors';
import { getProvider } from '@/lib/payments';
import type { AppRole } from '@/lib/types';

async function staff(required: AppRole[]) {
  const v = await getViewer();
  if (!v.user || !v.supabase || !hasRole(v.roles, required)) throw new Error('You do not have permission to do that.');
  return { supabase: v.supabase, user: v.user, roles: v.roles };
}

const toIso = (v: string) => (v ? new Date(v.length === 16 ? `${v}:00Z` : v).toISOString() : null);
const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/svg+xml', 'image/gif', 'image/avif'];

async function parseField(f: FieldDef, form: FormData, supabase: Awaited<ReturnType<typeof staff>>['supabase'], resourceKey: string): Promise<unknown> {
  const raw = form.get(f.name);
  const str = typeof raw === 'string' ? raw.trim() : '';
  switch (f.type) {
    case 'boolean': return form.get(f.name) === 'on';
    case 'number': case 'money': {
      if (str === '') return null;
      const n = Number(str);
      if (!Number.isFinite(n)) throw new Error(`${f.label} must be a number.`);
      return n;
    }
    case 'datetime': return toIso(str);
    case 'json': {
      if (!str) return f.default !== undefined ? JSON.parse(String(f.default)) : null;
      try { return JSON.parse(str); } catch { throw new Error(`${f.label} is not valid JSON.`); }
    }
    case 'tags': return str ? str.split(',').map((x) => x.trim()).filter(Boolean) : [];
    case 'relation-multi': return form.getAll(f.name).map(String).filter(Boolean);
    case 'relation': case 'select': return str || null;
    case 'slug': {
      if (!str) return null;
      if (!/^[a-z0-9_-]+$/.test(str)) throw new Error(`${f.label} may only contain lowercase letters, numbers, dashes and underscores.`);
      return str;
    }
    case 'image': {
      const file = form.get(`${f.name}__file`);
      if (file instanceof File && file.size > 0) {
        if (file.size > 5 * 1024 * 1024) throw new Error('Images must be under 5 MB.');
        if (!IMAGE_TYPES.includes(file.type)) throw new Error('Upload a JPG, PNG, WEBP, AVIF, GIF or SVG image.');
        const ext = (file.name.split('.').pop() ?? 'img').toLowerCase().replace(/[^a-z0-9]/g, '');
        const path = `${resourceKey}/${crypto.randomUUID()}.${ext}`;
        const { error } = await supabase.storage.from('media').upload(path, file, { contentType: file.type, cacheControl: '31536000' });
        if (error) throw new Error('Image upload failed. Check that you have permission to upload media.');
        return supabase.storage.from('media').getPublicUrl(path).data.publicUrl;
      }
      if (str && !/^(https?:\/\/|\/)/.test(str)) throw new Error(`${f.label} must be a URL or an upload.`);
      return str || null;
    }
    default: return str || null;
  }
}

export async function saveResourceAction(_: ActionResult | null, form: FormData): Promise<ActionResult> {
  const key = String(form.get('__resource'));
  const id = String(form.get('__id') ?? '');
  const res = getResource(key);
  if (!res || res.readOnly) return { ok: false, error: 'Unknown resource.' };
  let ctx;
  try { ctx = await staff(res.roles); } catch (e) { return { ok: false, error: (e as Error).message }; }
  const isCreate = !id;
  if (isCreate && !res.canCreate) return { ok: false, error: 'Creating is not allowed here.' };

  const record: Record<string, unknown> = {};
  try {
    for (const f of res.fields) {
      if (f.createOnly && !isCreate) continue;
      const v = await parseField(f, form, ctx.supabase, key);
      if (f.required && (v === null || v === '')) throw new Error(`${f.label} is required.`);
      if (v === null && isCreate && f.default !== undefined) continue; // let DB default apply
      record[f.name] = v;
    }
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
  if (key === 'blog' && record.is_published && !record.published_at) record.published_at = new Date().toISOString();
  if (key === 'lotteries' && isCreate) record.created_by = ctx.user.id;

  const pk = res.pk ?? 'id';
  const q = isCreate
    ? ctx.supabase.from(res.table).insert(record).select(pk).single()
    : ctx.supabase.from(res.table).update(record).eq(pk, id).select(pk).single();
  const { data, error } = await q;
  if (error) return { ok: false, error: error.code === 'PGRST116' ? 'You do not have permission to change this record.' : friendlyError(error, 'Could not save. Check the values and try again.') };
  revalidatePath('/', 'layout');
  if (isCreate) redirect(`/admin/${key}/${encodeURIComponent(String((data as unknown as Record<string, unknown>)[pk]))}?saved=1`);
  return { ok: true, message: 'Saved.' };
}

export async function deleteResourceAction(form: FormData) {
  const key = String(form.get('__resource'));
  const id = String(form.get('__id'));
  const res = getResource(key);
  if (!res?.canDelete) throw new Error('Deleting is not allowed here.');
  const { supabase } = await staff(res.roles);
  const { error } = await supabase.from(res.table).delete().eq(res.pk ?? 'id', id);
  if (error) redirect(`/admin/${key}/${encodeURIComponent(id)}?error=${encodeURIComponent(error.code === '23503' ? 'This record is in use (for example it has tickets). Archive or unpublish it instead.' : friendlyError(error))}`);
  revalidatePath('/', 'layout');
  redirect(`/admin/${key}?deleted=1`);
}

// ---------------------------------------------------------------- draws
async function rpcAction(roles: AppRole[], fn: string, args: Record<string, unknown>, ok: string, path: string): Promise<ActionResult> {
  try {
    const { supabase } = await staff(roles);
    const { error } = await supabase.rpc(fn, args);
    if (error) return { ok: false, error: friendlyError(error) };
    revalidatePath(path);
    revalidatePath('/', 'layout');
    return { ok: true, message: ok };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

export async function drawAction(_: ActionResult | null, form: FormData): Promise<ActionResult> {
  const op = String(form.get('op'));
  const draw = String(form.get('draw_id'));
  switch (op) {
    case 'close': return rpcAction(['lottery_manager'], 'close_draw', { p_draw: draw }, 'Sales closed and ticket hash recorded.', '/admin/draws');
    case 'run': return rpcAction(['lottery_manager'], 'run_draw', { p_draw: draw }, 'Draw completed. Review the result, then publish.', '/admin/draws');
    case 'publish': return rpcAction(['lottery_manager'], 'publish_draw', { p_draw: draw }, 'Results published and players notified.', '/admin/draws');
    case 'cancel': return rpcAction(['lottery_manager'], 'cancel_draw', { p_draw: draw, p_reason: String(form.get('reason') || 'Cancelled by admin') }, 'Draw cancelled.', '/admin/draws');
    case 'schedule': return rpcAction(['lottery_manager'], 'schedule_draw', { p_lottery: String(form.get('lottery_id')), p_at: toIso(String(form.get('at'))) }, 'Draw scheduled with a new seed commitment.', '/admin/draws');
    case 'livestream': {
      try {
        const { supabase } = await staff(['lottery_manager']);
        const url = String(form.get('url') ?? '').trim();
        if (url && !/^https:\/\//.test(url)) return { ok: false, error: 'Use an https:// link.' };
        const { error } = await supabase.from('draws').update({ livestream_url: url || null }).eq('id', draw);
        if (error) return { ok: false, error: friendlyError(error) };
        revalidatePath('/admin/draws');
        return { ok: true, message: 'Livestream link saved.' };
      } catch (e) { return { ok: false, error: (e as Error).message }; }
    }
    default: return { ok: false, error: 'Unknown action.' };
  }
}

export async function settleCompetitionAction(_: ActionResult | null, form: FormData): Promise<ActionResult> {
  const winnerBid = String(form.get('winner_bid') ?? '').trim();
  return rpcAction(['lottery_manager'], 'settle_competition', { p_competition: String(form.get('competition_id')), p_winner_bid: winnerBid || null }, 'Challenge settled and results published.', '/admin/competitions');
}

export async function verifyWinnerAction(_: ActionResult | null, form: FormData): Promise<ActionResult> {
  return rpcAction(['lottery_manager', 'support_manager'], 'verify_winner', { p_winner: String(form.get('winner_id')), p_approve: form.get('decision') === 'approve', p_note: String(form.get('note') ?? '') || null }, form.get('decision') === 'approve' ? 'Winner verified and now public.' : 'Winner rejected.', '/admin/winners');
}

export async function reviewClaimAction(_: ActionResult | null, form: FormData): Promise<ActionResult> {
  return rpcAction(['support_manager', 'finance_manager'], 'review_claim', { p_claim: String(form.get('claim_id')), p_status: String(form.get('status')), p_admin_notes: String(form.get('notes') ?? '') || null }, 'Claim updated and player notified.', '/admin/claims');
}

export async function claimDocumentUrl(path: string) {
  const { supabase } = await staff(['support_manager', 'finance_manager']);
  const { data } = await supabase.storage.from('claims').createSignedUrl(path, 120);
  return data?.signedUrl ?? null;
}

export async function refundPaymentAction(_: ActionResult | null, form: FormData): Promise<ActionResult> {
  try {
    const { supabase } = await staff(['finance_manager']);
    const id = String(form.get('payment_id'));
    const reason = String(form.get('reason') ?? '').trim() || 'Refunded by finance';
    const { data: p } = await supabase.from('payments').select('*').eq('id', id).single();
    if (!p) return { ok: false, error: 'Payment not found.' };
    if (!p.is_demo && p.amount > 0) {
      const provider = getProvider(p.provider);
      if (!provider?.refund) return { ok: false, error: 'This provider does not support automatic refunds. Refund in the provider dashboard first.' };
      await provider.refund(p.provider_ref, Number(p.amount), p.currency);
    }
    const { error } = await supabase.rpc('refund_payment', { p_payment: id, p_reason: reason });
    if (error) return { ok: false, error: friendlyError(error) };
    revalidatePath('/admin/payments');
    return { ok: true, message: 'Refund recorded. Tickets released, cashback and points reversed.' };
  } catch (e) { return { ok: false, error: (e as Error).message }; }
}

export async function processCashbackAction(_: ActionResult | null): Promise<ActionResult> {
  return rpcAction(['finance_manager'], 'process_due_cashback', {}, 'Due cashback moved to available.', '/admin/cashback');
}

export async function reviewWithdrawalAction(_: ActionResult | null, form: FormData): Promise<ActionResult> {
  return rpcAction(['finance_manager'], 'review_withdrawal', { p_request: String(form.get('request_id')), p_status: String(form.get('status')), p_note: String(form.get('note') ?? '') || null }, 'Withdrawal updated.', '/admin/payments');
}

// ---------------------------------------------------------------- users
export async function updateUserAction(_: ActionResult | null, form: FormData): Promise<ActionResult> {
  try {
    const { supabase } = await staff(['support_manager']);
    const id = String(form.get('user_id'));
    const update: Record<string, unknown> = {
      kyc_status: String(form.get('kyc_status')),
      is_suspended: form.get('is_suspended') === 'on',
      suspension_reason: String(form.get('suspension_reason') ?? '') || null,
    };
    if (form.get('clear_flags') === 'on') update.risk_flags = [];
    if (form.get('lift_exclusion') === 'on') update.self_excluded_until = null;
    const { error } = await supabase.from('profiles').update(update).eq('id', id);
    if (error) return { ok: false, error: friendlyError(error) };
    revalidatePath(`/admin/users/${id}`);
    return { ok: true, message: 'Account updated.' };
  } catch (e) { return { ok: false, error: (e as Error).message }; }
}

export async function setRoleAction(_: ActionResult | null, form: FormData): Promise<ActionResult> {
  return rpcAction(['super_admin'], 'set_user_role', { p_user: String(form.get('user_id')), p_role: String(form.get('role')), p_grant: form.get('grant') === '1' }, 'Roles updated.', `/admin/users/${form.get('user_id')}`);
}

// ---------------------------------------------------------------- settings
export async function saveSettingsAction(_: ActionResult | null, form: FormData): Promise<ActionResult> {
  try {
    const { supabase } = await staff(['super_admin']);
    const list = (k: string) => String(form.get(k) ?? '').split(',').map((x) => x.trim().toUpperCase()).filter((x) => /^[A-Z]{2}$/.test(x));
    const json = (k: string) => { const s = String(form.get(k) ?? '').trim(); if (!s) return {}; try { return JSON.parse(s); } catch { throw new Error(`${k} is not valid JSON.`); } };
    const flag = (k: string) => form.get(k) === 'on';
    const update = {
      site_name: String(form.get('site_name')), tagline: String(form.get('tagline')), currency: String(form.get('currency')),
      demo_mode: flag('demo_mode'), real_money_enabled: flag('real_money_enabled'), paid_competitions_enabled: flag('paid_competitions_enabled'),
      deposits_enabled: flag('deposits_enabled'), withdrawals_enabled: flag('withdrawals_enabled'), cashback_redemption_enabled: flag('cashback_redemption_enabled'),
      gifting_enabled: flag('gifting_enabled'), wheel_enabled: flag('wheel_enabled'),
      min_age: Math.max(18, Number(form.get('min_age')) || 18), cashback_hold_days: Math.max(0, Number(form.get('cashback_hold_days')) || 0),
      blocked_countries: list('blocked_countries'), allowed_countries: list('allowed_countries'),
      support_email: String(form.get('support_email') ?? '') || null, contact_phone: String(form.get('contact_phone') ?? '') || null,
      contact_address: String(form.get('contact_address') ?? '') || null, legal_approval_reference: String(form.get('legal_approval_reference') ?? '') || null,
      social_links: json('social_links'), seo: json('seo'), footer: json('footer'),
    };
    const { error } = await supabase.from('site_settings').update(update).eq('id', 1);
    if (error) return { ok: false, error: friendlyError(error) };
    revalidatePath('/', 'layout');
    return { ok: true, message: 'Settings saved.' };
  } catch (e) { return { ok: false, error: (e as Error).message }; }
}

// ---------------------------------------------------------------- support
export async function staffReplyAction(_: ActionResult | null, form: FormData): Promise<ActionResult> {
  return rpcAction(['support_manager'], 'staff_reply_support', {
    p_ticket: String(form.get('ticket_id')), p_body: String(form.get('body') ?? ''), p_status: String(form.get('status') ?? 'pending'),
  }, 'Reply sent and player notified.', '/admin/support');
}

export async function reviewManualPaymentAction(_: ActionResult | null, form: FormData): Promise<ActionResult> {
  try {
    const { supabase } = await staff(['finance_manager']);
    const id = String(form.get('payment_id') ?? '');
    const approve = String(form.get('decision')) === 'approve';
    const note = String(form.get('note') ?? '').trim().slice(0, 300);
    if (!/^[0-9a-f-]{36}$/i.test(id)) return { ok: false, error: 'Invalid payment.' };
    const { data, error } = await supabase.rpc('review_manual_payment', { p_payment: id, p_approve: approve, p_note: note || null });
    if (error) return { ok: false, error: friendlyError(error) };
    revalidatePath('/admin/payments');
    const status = (data as { status?: string })?.status;
    if (approve && status !== 'succeeded') return { ok: false, error: 'Payment approved, but tickets could not be issued (the draw may be closed or sold out). Refund the player.' };
    return { ok: true, message: approve ? 'Approved. Tickets were issued to the player.' : 'Rejected. The player was notified.' };
  } catch (e) { return { ok: false, error: (e as Error).message }; }
}
