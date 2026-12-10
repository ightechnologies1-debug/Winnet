import { unsubscribeAction } from '@/app/actions/public';
import { PageHeader } from '@/components/ui';

export const dynamic = 'force-dynamic';

export default async function UnsubscribePage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token } = await searchParams;
  const ok = token ? await unsubscribeAction(token) : false;
  return <PageHeader title={ok ? 'You are unsubscribed' : 'Link not valid'} subtitle={ok ? 'You will no longer receive the Winnet newsletter.' : 'This unsubscribe link has expired or was already used.'} />;
}
