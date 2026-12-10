'use client';
import { useActionState, useState } from 'react';
import { saveResourceAction } from '@/app/actions/admin';
import { SubmitButton, FormMessage } from '@/components/forms';
import { Field, inputClass } from '@/components/ui';
import type { FieldDef } from '@/lib/admin/resources';
import { slugify, cn } from '@/lib/utils';

type Values = Record<string, unknown>;

function toInput(f: FieldDef, v: unknown): string {
  if (v === null || v === undefined) return f.default !== undefined && typeof f.default !== 'boolean' ? String(f.default) : '';
  if (f.type === 'datetime') return String(v).slice(0, 16);
  if (f.type === 'json') return JSON.stringify(v, null, 2);
  if (f.type === 'tags') return Array.isArray(v) ? v.join(', ') : String(v);
  return String(v);
}

export function ResourceForm({ resource, id, fields, values, options }: {
  resource: string; id: string | null; fields: FieldDef[]; values: Values; options: Record<string, [string, string][]>;
}) {
  const [state, action] = useActionState(saveResourceAction, null);
  const [slugTouched, setSlugTouched] = useState(Boolean(id));
  const [preview, setPreview] = useState<Record<string, string>>({});
  const isCreate = !id;

  return (
    <form action={action} className="space-y-6">
      <input type="hidden" name="__resource" value={resource} />
      <input type="hidden" name="__id" value={id ?? ''} />
      <div className="grid gap-5 md:grid-cols-2">
        {fields.map((f) => {
          const locked = f.createOnly && !isCreate;
          const val = values[f.name];
          const common = { id: `f-${f.name}`, name: f.name, disabled: locked, required: f.required && f.type !== 'boolean' && f.type !== 'image' };
          let control;
          switch (f.type) {
            case 'textarea': control = <textarea {...common} rows={3} defaultValue={toInput(f, val)} className={inputClass} />; break;
            case 'markdown': control = <textarea {...common} rows={10} defaultValue={toInput(f, val)} className={cn(inputClass, 'font-mono text-sm')} />; break;
            case 'json': control = <textarea {...common} required={false} rows={6} defaultValue={toInput(f, val)} className={cn(inputClass, 'font-mono text-xs')} spellCheck={false} />; break;
            case 'number': case 'money': control = <input {...common} type="number" step={f.type === 'money' ? '0.01' : 'any'} defaultValue={toInput(f, val)} className={inputClass} />; break;
            case 'datetime': control = <input {...common} type="datetime-local" defaultValue={toInput(f, val)} className={inputClass} />; break;
            case 'boolean': control = (
              <label className="flex items-center gap-3 rounded-xl border border-line px-3.5 py-2.5 text-sm">
                <input id={common.id} name={f.name} type="checkbox" defaultChecked={val === undefined || val === null ? f.default === true : Boolean(val)} disabled={locked} className="h-4 w-4 accent-[rgb(var(--gold))]" /> {f.label}
              </label>
            ); break;
            case 'select': control = (
              <select {...common} defaultValue={toInput(f, val)} className={inputClass}>
                {!f.required && <option value="">—</option>}
                {f.options?.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select>
            ); break;
            case 'relation': control = (
              <select {...common} defaultValue={toInput(f, val)} className={inputClass}>
                <option value="">— None —</option>
                {(options[f.name] ?? []).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select>
            ); break;
            case 'relation-multi': {
              const sel = new Set(Array.isArray(val) ? (val as string[]) : []);
              control = (
                <div className="flex flex-wrap gap-2 rounded-xl border border-line p-3">
                  {(options[f.name] ?? []).map(([v, l]) => (
                    <label key={v} className="inline-flex items-center gap-2 rounded-full border border-line px-3 py-1 text-sm">
                      <input type="checkbox" name={f.name} value={v} defaultChecked={sel.has(v)} className="accent-[rgb(var(--gold))]" /> {l}
                    </label>
                  ))}
                </div>
              );
              break;
            }
            case 'image': {
              const current = preview[f.name] ?? toInput(f, val);
              control = (
                <div className="space-y-2">
                  <div className="flex items-start gap-4">
                    {current && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={current} alt="" className="h-20 w-28 rounded-lg border border-line bg-surface object-contain" />
                    )}
                    <div className="flex-1 space-y-2">
                      <input {...common} type="text" placeholder="https://… or /prizes/car.svg" defaultValue={toInput(f, val)} className={inputClass} onBlur={(e) => setPreview((p) => ({ ...p, [f.name]: e.target.value }))} />
                      <input name={`${f.name}__file`} type="file" accept="image/*" aria-label={`Upload ${f.label}`} className="text-sm" onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) setPreview((p) => ({ ...p, [f.name]: URL.createObjectURL(file) }));
                      }} />
                    </div>
                  </div>
                </div>
              );
              break;
            }
            case 'slug': control = (
              <input {...common} defaultValue={toInput(f, val)} className={cn(inputClass, 'font-mono')} pattern="[a-z0-9_-]+" onInput={() => setSlugTouched(true)} />
            ); break;
            default: control = (
              <input {...common} type="text" defaultValue={toInput(f, val)} className={inputClass} placeholder={f.placeholder}
                onChange={(e) => {
                  if (!isCreate || slugTouched || (f.name !== 'title' && f.name !== 'name')) return;
                  const slug = document.getElementById('f-slug') as HTMLInputElement | null;
                  if (slug) slug.value = slugify(e.target.value);
                }} />
            );
          }
          return (
            <div key={f.name} className={f.full || ['markdown', 'json', 'image', 'relation-multi'].includes(f.type) ? 'md:col-span-2' : ''}>
              {f.type === 'boolean' ? control : <Field label={f.label + (f.required ? ' *' : '')} htmlFor={common.id} hint={locked ? 'Set when created.' : f.help}>{control}</Field>}
            </div>
          );
        })}
      </div>
      <div className="sticky bottom-0 -mx-6 flex items-center gap-4 border-t border-line bg-card/95 px-6 py-4 backdrop-blur">
        <SubmitButton pendingText="Saving">{isCreate ? 'Create' : 'Save changes'}</SubmitButton>
        <div className="flex-1"><FormMessage state={state} /></div>
      </div>
    </form>
  );
}
