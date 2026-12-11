import type { Metadata } from 'next';
import Link from 'next/link';
import { AuthShell } from '@/components/AuthShell';
import { LoginForm } from '@/components/AuthForms';
import { GoogleButton } from '@/components/GoogleButton';

export const metadata: Metadata = { title: 'Sign in', robots: { index: false } };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string; error?: string }> }) {
  const { next, error } = await searchParams;
  return (
    <AuthShell title="Welcome back" subtitle="Sign in to play, check your tickets and claim prizes." footer={<>New to Winnet? <Link href="/register" className="font-semibold text-ink underline">Create an account</Link></>}>
      {error && <p role="alert" className="mb-4 rounded-xl border border-danger/40 bg-danger/10 px-4 py-3 text-sm">That sign-in link didn’t work or has expired. Please try again.</p>}
      <GoogleButton next={next} />
      <LoginForm next={next} />
    </AuthShell>
  );
}
