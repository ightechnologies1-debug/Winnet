import 'server-only';
import { serverEnv } from '@/lib/env';
import { demoProvider } from './demo';
import { stripeProvider } from './stripe';
import { flutterwaveProvider } from './flutterwave';
import { chapaProvider } from './chapa';
import { manualProvider } from './manual';
import type { PaymentProvider } from './types';

// Every adapter shares one interface. Manual methods are reviewed by finance staff.
const providers: Record<string, PaymentProvider> = {
  demo: demoProvider,
  chapa: chapaProvider,
  telebirr: manualProvider('telebirr', 'Telebirr transfer'),
  cbe: manualProvider('cbe', 'CBE bank transfer'),
  bank_transfer: manualProvider('bank_transfer', 'Bank transfer'),
  stripe: stripeProvider,
  flutterwave: flutterwaveProvider,
};

export function getProvider(key: string): PaymentProvider | null {
  const p = providers[key];
  if (!p) return null;
  // Hard legal gate: non-demo providers are unusable unless the deployment opts in.
  if (!p.isDemo && !serverEnv().realMoneyEnabled) return null;
  return p.configured() ? p : null;
}

export function listProviderKeys() {
  return Object.keys(providers);
}

export type { PaymentProvider } from './types';
