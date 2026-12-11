// Centralised environment access. Server-only values must never be imported into client components.
export const env = {
  siteUrl: process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000',
  supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL ?? '',
  supabaseAnonKey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? '',
};

export function serverEnv() {
  if (typeof window !== 'undefined') throw new Error('serverEnv() called in the browser');
  return {
    serviceRoleKey: process.env.SUPABASE_SERVICE_ROLE_KEY ?? '',
    realMoneyEnabled: process.env.REAL_MONEY_ENABLED === 'true',
    cronSecret: process.env.CRON_SECRET ?? '',
    blockedCountries: (process.env.BLOCKED_COUNTRIES ?? '')
      .split(',').map((c) => c.trim().toUpperCase()).filter(Boolean),
    resendKey: process.env.RESEND_API_KEY ?? '',
    emailFrom: process.env.EMAIL_FROM ?? 'Winnet <no-reply@winnet.com>',
    twilio: {
      sid: process.env.TWILIO_ACCOUNT_SID ?? '',
      token: process.env.TWILIO_AUTH_TOKEN ?? '',
      from: process.env.TWILIO_FROM ?? '',
    },
    stripe: { secret: process.env.STRIPE_SECRET_KEY ?? '', webhookSecret: process.env.STRIPE_WEBHOOK_SECRET ?? '' },
    flutterwave: { secret: process.env.FLUTTERWAVE_SECRET_KEY ?? '', webhookHash: process.env.FLUTTERWAVE_WEBHOOK_HASH ?? '' },
    chapa: { secret: process.env.CHAPA_SECRET_KEY ?? '', webhookSecret: process.env.CHAPA_WEBHOOK_SECRET ?? '' },
  };
}

export const isSupabaseConfigured = () => Boolean(env.supabaseUrl && env.supabaseAnonKey);
