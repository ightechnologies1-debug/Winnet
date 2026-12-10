import { requireStaff } from '@/lib/auth';
import { AdminTitle } from '@/components/admin/AdminTitle';
import { Table, buttonClass, inputClass } from '@/components/ui';
import { dateTime } from '@/lib/format';

export const metadata = { title: 'Audit log' };

export default async function AuditAdmin({ searchParams }: { searchParams: Promise<{ entity?: string }> }) {
  const { supabase } = await requireStaff('audit');
  const { entity } = await searchParams;
  let q = supabase.from('audit_logs').select('*, actor:profiles(email)').order('created_at', { ascending: false }).limit(200);
  if (entity) q = q.eq('entity', entity);
  const { data } = await q;
  return (
    <>
      <AdminTitle title="Audit log" description="Append-only record of administrative changes, draws, payments and refunds." action={<a href="/api/admin/export/audit" className={buttonClass('outline', 'sm')}>Export CSV</a>} />
      <form className="flex max-w-sm gap-2"><label htmlFor="entity" className="sr-only">Entity</label><input id="entity" name="entity" defaultValue={entity} placeholder="Filter by table, e.g. draws" className={inputClass} /><button className={buttonClass('ink', 'md')}>Filter</button></form>
      <Table head={['When', 'Who', 'Action', 'Entity', 'Details']}>
        {(data ?? []).map((l: Record<string, any>) => ( // eslint-disable-line @typescript-eslint/no-explicit-any
          <tr key={l.id} className="align-top">
            <td className="px-4 py-3 whitespace-nowrap">{dateTime(l.created_at)}</td>
            <td className="px-4 py-3">{l.actor?.email ?? (l.actor_id ? l.actor_id.slice(0, 8) : 'system')}</td>
            <td className="px-4 py-3 font-semibold">{l.action}</td>
            <td className="px-4 py-3">{l.entity}<p className="font-mono text-xs text-muted">{l.entity_id?.slice(0, 12)}</p></td>
            <td className="px-4 py-3"><details><summary className="cursor-pointer text-xs">View</summary><pre className="mt-2 max-h-64 max-w-xl overflow-auto rounded-lg bg-surface p-3 text-xs">{JSON.stringify(l.data, null, 2)}</pre></details></td>
          </tr>
        ))}
      </Table>
    </>
  );
}
