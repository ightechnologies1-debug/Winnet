import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireUser } from '@/lib/auth';
import { getResource } from '@/lib/admin/resources';
import { hasRole } from '@/lib/rbac';
import { deleteResourceAction } from '@/app/actions/admin';
import { AdminTitle } from '@/components/admin/AdminTitle';
import { ResourceForm } from '@/components/admin/ResourceForm';
import { CompetitionPanel, LotteryPanel } from '@/components/admin/Panels';
import { Button, Card, Notice } from '@/components/ui';

export default async function ResourceEdit({ params, searchParams }: { params: Promise<{ resource: string; id: string }>; searchParams: Promise<{ saved?: string; error?: string }> }) {
  const [{ resource, id: rawId }, sp] = await Promise.all([params, searchParams]);
  const res = getResource(resource);
  if (!res || res.readOnly) notFound();
  const { supabase, roles } = await requireUser('/admin');
  if (!hasRole(roles, res.roles)) notFound();
  const id = decodeURIComponent(rawId);
  const isNew = id === 'new';
  if (isNew && !res.canCreate) notFound();

  let values: Record<string, unknown> = {};
  if (!isNew) {
    const { data } = await supabase.from(res.table).select('*').eq(res.pk ?? 'id', id).maybeSingle();
    if (!data) notFound();
    values = data;
  }
  const options: Record<string, [string, string][]> = {};
  await Promise.all(res.fields.filter((f) => f.relation).map(async (f) => {
    const rel = f.relation!;
    const pkCol = rel.table === 'reward_tiers' ? 'key' : 'id';
    let q = supabase.from(rel.table).select(`${pkCol}, ${rel.label}`).order(rel.label).limit(500);
    if (rel.filter) q = q.eq(rel.filter[0], rel.filter[1]);
    const { data } = await q;
    options[f.name] = ((data ?? []) as unknown as Record<string, string>[]).filter((r) => !(rel.table === res.table && r[pkCol] === id)).map((r) => [r[pkCol], r[rel.label]]);
  }));

  return (
    <>
      <nav className="text-sm text-muted"><Link href={`/admin/${res.key}`} className="hover:text-ink">{res.label}</Link></nav>
      <AdminTitle title={isNew ? `New ${res.singular}` : String(values.title ?? values.name ?? values.label ?? values.key ?? res.singular)} description={res.description} />
      {sp.saved && <Notice tone="success">Saved.</Notice>}
      {sp.error && <Notice tone="error">{sp.error}</Notice>}
      <div className="grid gap-6 2xl:grid-cols-[1fr_380px]">
        <Card className="p-6"><ResourceForm resource={res.key} id={isNew ? null : id} fields={res.fields} values={values} options={options} /></Card>
        {!isNew && (
          <div className="space-y-6">
            {res.key === 'lotteries' && <LotteryPanel lotteryId={id} />}
            {res.key === 'competitions' && <CompetitionPanel competitionId={id} />}
            {res.key === 'lotteries' && <Card className="p-5 text-sm"><Link className="font-semibold underline" href={`/lotteries/${values.slug}`} target="_blank">View on site</Link></Card>}
            {res.canDelete && (
              <Card className="p-5">
                <h2 className="font-display text-base">Delete</h2>
                <p className="mt-1 text-sm text-muted">Permanent. Records in use (for example with tickets) cannot be deleted; unpublish or archive them instead.</p>
                <form action={deleteResourceAction} className="mt-3">
                  <input type="hidden" name="__resource" value={res.key} /><input type="hidden" name="__id" value={id} />
                  <Button variant="danger" size="sm">Delete {res.singular}</Button>
                </form>
              </Card>
            )}
          </div>
        )}
      </div>
    </>
  );
}
