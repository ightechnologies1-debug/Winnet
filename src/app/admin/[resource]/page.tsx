import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireUser } from '@/lib/auth';
import { getResource } from '@/lib/admin/resources';
import { hasRole } from '@/lib/rbac';
import { AdminTitle } from '@/components/admin/AdminTitle';
import { Badge, LinkButton, Notice, StatusBadge, inputClass, buttonClass } from '@/components/ui';
import { dateTime, money } from '@/lib/format';

const PAGE = 25;

export async function generateMetadata({ params }: { params: Promise<{ resource: string }> }) {
  return { title: getResource((await params).resource)?.label ?? 'Admin' };
}

export default async function ResourceList({ params, searchParams }: { params: Promise<{ resource: string }>; searchParams: Promise<{ q?: string; page?: string; deleted?: string }> }) {
  const [{ resource }, sp] = await Promise.all([params, searchParams]);
  const res = getResource(resource);
  if (!res) notFound();
  const { supabase, roles } = await requireUser('/admin');
  if (!hasRole(roles, res.roles)) notFound();
  const page = Math.max(1, Number(sp.page) || 1);
  const pk = res.pk ?? 'id';

  let q = supabase.from(res.table).select('*', { count: 'exact' }).order(res.order[0], { ascending: res.order[1] }).range((page - 1) * PAGE, page * PAGE - 1);
  if (sp.q && res.search?.length) {
    const term = sp.q.replace(/[%,()]/g, ' ').trim().slice(0, 60);
    if (term) q = q.or(res.search.map((c) => `${c}.ilike.%${term}%`).join(','));
  }
  const { data, count, error } = await q;
  const rows = (data ?? []) as Record<string, unknown>[];
  const pages = Math.max(1, Math.ceil((count ?? 0) / PAGE));

  const cell = (type: string | undefined, v: unknown, row: Record<string, unknown>) => {
    if (type === 'boolean') return v ? <Badge tone="success">Yes</Badge> : <Badge>No</Badge>;
    if (type === 'money') return money(Number(v ?? 0), String(row.currency ?? 'ETB'));
    if (type === 'datetime') return dateTime(v as string | null);
    if (type === 'status') return <StatusBadge status={String(v)} />;
    // eslint-disable-next-line @next/next/no-img-element
    if (type === 'image') return v ? <img src={String(v)} alt="" className="h-10 w-14 rounded border border-line bg-surface object-contain" /> : null;
    return <span className="line-clamp-2">{v == null ? '—' : String(v)}</span>;
  };

  return (
    <>
      <AdminTitle title={res.label} description={res.description} action={<>
        {res.exportKey && <a href={`/api/admin/export/${res.exportKey}`} className={buttonClass('outline', 'sm')}>Export CSV</a>}
        {res.canCreate && <LinkButton href={`/admin/${res.key}/new`} size="sm">New {res.singular}</LinkButton>}
      </>} />
      {sp.deleted && <Notice tone="success">Deleted.</Notice>}
      {error && <Notice tone="error">Could not load records.</Notice>}
      {res.search?.length ? (
        <form className="flex max-w-md gap-2"><label htmlFor="q" className="sr-only">Search</label><input id="q" name="q" defaultValue={sp.q} placeholder={`Search ${res.label.toLowerCase()}`} className={inputClass} /><button className={buttonClass('ink', 'md')}>Search</button></form>
      ) : null}
      <div className="overflow-x-auto rounded-2xl border border-line bg-card">
        <table className="w-full min-w-[720px] text-sm">
          <thead className="bg-surface text-left text-muted"><tr>{res.list.map((c) => <th key={c.name} className="px-4 py-3 font-semibold">{c.label}</th>)}<th className="px-4 py-3" /></tr></thead>
          <tbody className="divide-y divide-line">
            {rows.map((r) => (
              <tr key={String(r[pk])} className="hover:bg-surface/60">
                {res.list.map((c) => <td key={c.name} className="px-4 py-3">{cell(c.type, r[c.name], r)}</td>)}
                <td className="px-4 py-3 text-right">{!res.readOnly && <Link href={`/admin/${res.key}/${encodeURIComponent(String(r[pk]))}`} className="font-semibold text-gold-deep hover:underline">Edit</Link>}</td>
              </tr>
            ))}
            {!rows.length && <tr><td colSpan={res.list.length + 1} className="px-4 py-10 text-center text-muted">No records yet.</td></tr>}
          </tbody>
        </table>
      </div>
      {pages > 1 && (
        <nav className="flex items-center gap-3 text-sm" aria-label="Pagination">
          {page > 1 && <Link className={buttonClass('outline', 'sm')} href={`?${new URLSearchParams({ ...(sp.q ? { q: sp.q } : {}), page: String(page - 1) })}`}>Previous</Link>}
          <span className="text-muted">Page {page} of {pages}</span>
          {page < pages && <Link className={buttonClass('outline', 'sm')} href={`?${new URLSearchParams({ ...(sp.q ? { q: sp.q } : {}), page: String(page + 1) })}`}>Next</Link>}
        </nav>
      )}
    </>
  );
}
