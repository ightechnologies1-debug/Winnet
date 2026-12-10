import type { Metadata } from 'next';
import Link from 'next/link';
import { AuthShell } from '@/components/AuthShell';
import { ForgotForm } from '@/components/AuthForms';

export const metadata: Metadata = { title: 'Forgot password', robots: { index: false } };

export default function ForgotPage() {
  return (
    <AuthShell title="Reset your password" subtitle="We will email you a secure link." footer={<Link href="/login" className="underline">Back to sign in</Link>}>
      <ForgotForm />
    </AuthShell>
  );
}
