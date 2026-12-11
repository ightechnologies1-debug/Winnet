import type { Metadata } from 'next';
import Link from 'next/link';
import { AuthShell } from '@/components/AuthShell';
import { RegisterForm } from '@/components/AuthForms';
import { GoogleButton } from '@/components/GoogleButton';
import { getSettings } from '@/lib/data';

export const metadata: Metadata = { title: 'Create your account' };

export default async function RegisterPage({ searchParams }: { searchParams: Promise<{ ref?: string }> }) {
  const [{ ref }, s] = await Promise.all([searchParams, getSettings()]);
  return (
    <AuthShell title="Create your account" subtitle={`It takes about two minutes. You must be ${s.min_age} or older.`} footer={<>Already have an account? <Link href="/login" className="font-semibold text-ink underline">Sign in</Link></>}>
      <p className="mb-3 text-xs text-muted">By continuing with Google you confirm you are {s.min_age} or older and accept the <Link href="/terms" className="underline">Terms</Link> and <Link href="/privacy" className="underline">Privacy Policy</Link>. You’ll add your date of birth before your first play.</p>
      <GoogleButton label="Sign up with Google" />
      <RegisterForm minAge={s.min_age} referral={ref} />
    </AuthShell>
  );
}
