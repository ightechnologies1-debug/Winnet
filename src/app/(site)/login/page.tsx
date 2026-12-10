import type { Metadata } from 'next';
import Link from 'next/link';
import { AuthShell } from '@/components/AuthShell';
import { LoginForm } from '@/components/AuthForms';

export const metadata: Metadata = { title: 'Sign in', robots: { index: false } };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  return (
    <AuthShell title="Welcome back" subtitle="Sign in to play, check your tickets and claim prizes." footer={<>New to Winnet? <Link href="/register" className="font-semibold text-ink underline">Create an account</Link></>}>
      <LoginForm next={next} />
    </AuthShell>
  );
}
