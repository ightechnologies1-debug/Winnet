import Link from 'next/link';
import { requireUser } from '@/lib/auth';
import { getSettings } from '@/lib/data';
import { DashHeader } from '@/components/dashboard/DashHeader';
import { LimitsForm, ProfileForm, SelfExcludeForm } from '@/components/dashboard/Forms';
import { Card, Notice } from '@/components/ui';
import { date } from '@/lib/format';

export default async function SettingsPage() {
  const { profile } = await requireUser('/dashboard/settings');
  const settings = await getSettings();
  if (!profile) return <Notice tone="error">Profile not found. Contact support.</Notice>;
  const excluded = profile.self_excluded_until && new Date(profile.self_excluded_until) > new Date();
  return (
    <>
      <DashHeader title="Account Settings" />
      <Card className="p-6"><h2 className="mb-5 font-display text-lg">Profile</h2><ProfileForm p={profile} /></Card>
      <Card className="p-6">
        <h2 className="font-display text-lg">Password</h2>
        <p className="mt-1 text-sm text-muted">We will email you a secure link to set a new password.</p>
        <Link href="/forgot-password" className="mt-3 inline-block text-sm font-semibold underline">Change password</Link>
      </Card>
      <Card id="responsible-play" className="p-6">
        <h2 className="font-display text-lg">Responsible play</h2>
        <p className="mt-1 text-sm text-muted">Lower limits apply straight away. Higher limits are reviewed after a 24-hour cooling-off period.</p>
        <div className="mt-5"><LimitsForm p={profile} currency={settings.currency} /></div>
        <div className="mt-8 border-t border-line pt-6">
          <h3 className="font-display text-base">Take a break</h3>
          {excluded ? <Notice tone="warn" className="mt-3">You are on a break until {date(profile.self_excluded_until)}. You cannot play until then.</Notice> : <div className="mt-3 max-w-md"><SelfExcludeForm /></div>}
        </div>
        <p className="mt-6 text-sm text-muted">Need to talk to someone? Read our <Link href="/responsible-play" className="underline">Responsible Play</Link> page for support organisations.</p>
      </Card>
    </>
  );
}
