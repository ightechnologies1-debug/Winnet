import 'server-only';
import { serverEnv } from '@/lib/env';
import { demoProvider } from './demo';
import { stripeProvider } from './stripe';
import { flutterwaveProvider } from './flutterwave';
import type { PaymentProvider } from './types';

// Bank transfer and mobile-money aggregators plug in here with the same interface.
const providers: Record<string, PaymentProvider> = {
  demo: demoProvider,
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
