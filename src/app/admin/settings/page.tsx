import { requireStaff } from '@/lib/auth';
import { getSettings } from '@/lib/data';
import { saveSettingsAction } from '@/app/actions/admin';
import { AdminTitle } from '@/components/admin/AdminTitle';
import { ActionForm } from '@/components/admin/ActionForm';
import { Button, Card, Field, Notice, inputClass } from '@/components/ui';

export const metadata = { title: 'Platform settings' };

export default async function SettingsAdmin() {
  await requireStaff('settings');
  const s = await getSettings();
  const envGate = process.env.REAL_MONEY_ENABLED === 'true';
  const Toggle = ({ name, label, hint, danger }: { name: keyof typeof s; label: string; hint?: string; danger?: boolean }) => (
    <label className={`flex items-start gap-3 rounded-xl border p-3 text-sm ${danger ? 'border-danger/40' : 'border-line'}`}>
      <input type="checkbox" name={name} defaultChecked={Boolean(s[name])} className="mt-0.5 h-4 w-4 accent-[rgb(var(--gold))]" />
      <span><span className="font-semibold">{label}</span>{hint && <span className="block text-muted">{hint}</span>}</span>
    </label>
  );
  return (
    <>
      <AdminTitle title="Platform settings" description="Site identity, legal switches, geography, SEO and social links. Every change is audit-logged." />
      <ActionForm action={saveSettingsAction} className="space-y-6">
        <Card className="grid gap-4 p-6 md:grid-cols-2">
          <h2 className="font-display text-lg md:col-span-2">Brand</h2>
          <Field label="Site name" htmlFor="site_name"><input id="site_name" name="site_name" defaultValue={s.site_name} className={inputClass} required /></Field>
          <Field label="Tagline" htmlFor="tagline"><input id="tagline" name="tagline" defaultValue={s.tagline} className={inputClass} required /></Field>
          <Field label="Default currency" htmlFor="currency"><input id="currency" name="currency" defaultValue={s.currency} maxLength={3} className={inputClass} /></Field>
          <Field label="Support email" htmlFor="support_email"><input id="support_email" name="support_email" type="email" defaultValue={s.support_email ?? ''} className={inputClass} /></Field>
          <Field label="Contact phone" htmlFor="contact_phone"><input id="contact_phone" name="contact_phone" defaultValue={s.contact_phone ?? ''} className={inputClass} /></Field>
          <Field label="Contact address" htmlFor="contact_address"><input id="contact_address" name="contact_address" defaultValue={s.contact_address ?? ''} className={inputClass} /></Field>
        </Card>
        <Card className="space-y-3 p-6">
          <h2 className="font-display text-lg">Legal switches</h2>
          {!envGate && <Notice tone="warn">The deployment flag REAL_MONEY_ENABLED is off, so real payment providers stay unusable even if the switches below are on.</Notice>}
          <Field label="Licence / legal approval reference" htmlFor="legal_approval_reference" hint="Required before real money can be enabled. Shown in the site footer."><input id="legal_approval_reference" name="legal_approval_reference" defaultValue={s.legal_approval_reference ?? ''} className={inputClass} /></Field>
          <div className="grid gap-3 md:grid-cols-2">
            <Toggle name="demo_mode" label="Demo mode" hint="Simulated payments, clearly labelled tickets and results." />
            <Toggle name="real_money_enabled" label="Real-money purchases" hint="Only after licences are granted in every operating jurisdiction." danger />
            <Toggle name="paid_competitions_enabled" label="Paid Bid Challenges" danger />
            <Toggle name="deposits_enabled" label="Wallet deposits" danger />
            <Toggle name="withdrawals_enabled" label="Withdrawals" danger />
            <Toggle name="cashback_redemption_enabled" label="Cashback redemption" hint="Requires legally approved terms." danger />
            <Toggle name="gifting_enabled" label="Gift tickets" />
            <Toggle name="wheel_enabled" label="Promotional wheel" />
          </div>
        </Card>
        <Card className="grid gap-4 p-6 md:grid-cols-2">
          <h2 className="font-display text-lg md:col-span-2">Eligibility</h2>
          <Field label="Minimum age" htmlFor="min_age"><input id="min_age" name="min_age" type="number" min={18} defaultValue={s.min_age} className={inputClass} /></Field>
          <Field label="Cashback holding period (days)" htmlFor="cashback_hold_days"><input id="cashback_hold_days" name="cashback_hold_days" type="number" min={0} defaultValue={s.cashback_hold_days} className={inputClass} /></Field>
          <Field label="Blocked countries (ISO codes, comma separated)" htmlFor="blocked_countries"><input id="blocked_countries" name="blocked_countries" defaultValue={s.blocked_countries.join(', ')} className={inputClass} /></Field>
          <Field label="Allowed countries (blank = all not blocked)" htmlFor="allowed_countries"><input id="allowed_countries" name="allowed_countries" defaultValue={s.allowed_countries.join(', ')} className={inputClass} /></Field>
        </Card>
        <Card className="grid gap-4 p-6">
          <h2 className="font-display text-lg">SEO, footer and social links</h2>
          <Field label="SEO (JSON)" htmlFor="seo" hint='{"title": "...", "description": "...", "keywords": "...", "og_image": "https://..."}'><textarea id="seo" name="seo" rows={4} defaultValue={JSON.stringify(s.seo, null, 2)} className={`${inputClass} font-mono text-xs`} /></Field>
          <Field label="Footer (JSON)" htmlFor="footer" hint='{"about": "...", "copyright": "..."}'><textarea id="footer" name="footer" rows={3} defaultValue={JSON.stringify(s.footer, null, 2)} className={`${inputClass} font-mono text-xs`} /></Field>
          <Field label="Social links (JSON)" htmlFor="social_links" hint='{"facebook": "https://...", "instagram": "https://...", "x": "https://...", "tiktok": "...", "youtube": "...", "telegram": "..."}'><textarea id="social_links" name="social_links" rows={4} defaultValue={JSON.stringify(s.social_links, null, 2)} className={`${inputClass} font-mono text-xs`} /></Field>
        </Card>
        <Button size="lg">Save settings</Button>
      </ActionForm>
    </>
  );
}
