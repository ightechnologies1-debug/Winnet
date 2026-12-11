'use client';
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { Bell, Download, Share, X } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';

type BIPEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }> };

const VAPID = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? '';
const ASKED_KEY = 'winnet.push.asked';

const isStandalone = () =>
  typeof window !== 'undefined' &&
  (window.matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true);
const isIOS = () => typeof navigator !== 'undefined' && /iphone|ipad|ipod/i.test(navigator.userAgent);

function b64ToBytes(b64: string) {
  const s = atob((b64 + '='.repeat((4 - (b64.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(s, (c) => c.charCodeAt(0));
}

function readStore(key: string) { try { return localStorage.getItem(key); } catch { return null; } }
function writeStore(key: string, v: string) { try { localStorage.setItem(key, v); } catch { /* private mode */ } }

export async function enablePush(): Promise<'on' | 'denied' | 'unsupported' | 'error'> {
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !VAPID) return 'unsupported';
  const perm = await Notification.requestPermission();
  if (perm !== 'granted') return 'denied';
  try {
    const reg = await navigator.serviceWorker.ready;
    const sub = (await reg.pushManager.getSubscription()) ??
      (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToBytes(VAPID) }));
    const json = sub.toJSON() as { endpoint: string; keys?: { p256dh?: string; auth?: string } };
    const { error } = await createClient().rpc('push_subscribe', {
      p_endpoint: json.endpoint, p_p256dh: json.keys?.p256dh ?? null, p_auth: json.keys?.auth ?? null, p_user_agent: navigator.userAgent,
    });
    return error ? 'error' : 'on';
  } catch { return 'error'; }
}

/** Small "Get app" pill for the header. Uses the browser install prompt, or shows iPhone steps. */
export function InstallButton() {
  const [evt, setEvt] = useState<BIPEvent | null>(null);
  const [show, setShow] = useState(false);
  const [iosHelp, setIosHelp] = useState(false);

  useEffect(() => {
    if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
    if (isStandalone()) return;
    if (isIOS()) setShow(true);
    const onPrompt = (e: Event) => { e.preventDefault(); setEvt(e as BIPEvent); setShow(true); };
    const onInstalled = () => { setShow(false); setEvt(null); };
    window.addEventListener('beforeinstallprompt', onPrompt);
    window.addEventListener('appinstalled', onInstalled);
    return () => { window.removeEventListener('beforeinstallprompt', onPrompt); window.removeEventListener('appinstalled', onInstalled); };
  }, []);

  if (!show) return null;
  async function install() {
    if (evt) { await evt.prompt(); const r = await evt.userChoice; if (r.outcome === 'accepted') setShow(false); setEvt(null); }
    else setIosHelp(true);
  }
  return (
    <>
      <motion.button type="button" onClick={install} initial={{ opacity: 0, scale: 0.85 }} animate={{ opacity: 1, scale: 1 }} transition={{ type: 'spring', stiffness: 400, damping: 22, delay: 0.4 }}
        className="inline-flex h-8 items-center gap-1.5 rounded-full bg-gold px-3 text-xs font-bold text-navy shadow-ball hover:bg-gold-deep hover:text-white sm:h-9">
        <Download className="h-3.5 w-3.5" aria-hidden />Get app
      </motion.button>
      {typeof document !== 'undefined' && createPortal(<AnimatePresence>
        {iosHelp && (
          <motion.div role="dialog" aria-label="Install on iPhone" className="fixed inset-x-3 bottom-3 z-[60] rounded-2xl border border-line bg-card p-4 shadow-lift"
            initial={{ y: 40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 40, opacity: 0 }}>
            <button type="button" onClick={() => setIosHelp(false)} className="absolute right-3 top-3 text-muted" aria-label="Close"><X className="h-4 w-4" /></button>
            <p className="font-semibold">Install Winnet on your iPhone</p>
            <ol className="mt-2 space-y-1 text-sm text-muted">
              <li>1. Tap <Share className="inline h-4 w-4 align-[-3px]" /> Share in Safari.</li>
              <li>2. Choose <span className="font-semibold text-ink">Add to Home Screen</span>.</li>
              <li>3. Tap <span className="font-semibold text-ink">Add</span>.</li>
            </ol>
          </motion.div>
        )}
      </AnimatePresence>, document.body)}
    </>
  );
}

/** One-time, dismissible prompt asking to allow notifications. */
export function PushPrompt() {
  const [open, setOpen] = useState(false);
  const [state, setState] = useState<'idle' | 'busy' | 'on' | 'denied' | 'error'>('idle');

  useEffect(() => {
    if (typeof window === 'undefined' || !('Notification' in window) || !('PushManager' in window) || !VAPID) return;
    if (Notification.permission === 'denied') return;
    const asked = Number(readStore(ASKED_KEY) ?? 0);
    if (Notification.permission === 'granted') { if (!asked) enablePush().then(() => writeStore(ASKED_KEY, String(Date.now()))); return; }
    if (asked && Date.now() - asked < 7 * 86400_000) return;
    const t = setTimeout(() => setOpen(true), 6000);
    return () => clearTimeout(t);
  }, []);

  function later() { writeStore(ASKED_KEY, String(Date.now())); setOpen(false); }
  async function allow() {
    setState('busy');
    const r = await enablePush();
    writeStore(ASKED_KEY, String(Date.now()));
    setState(r === 'on' ? 'on' : r === 'denied' ? 'denied' : 'error');
    setTimeout(() => setOpen(false), r === 'on' ? 1800 : 3500);
  }

  return (
    <AnimatePresence>
      {open && (
        <motion.div role="dialog" aria-label="Notifications" className="fixed bottom-3 left-3 right-3 z-[55] mx-auto max-w-sm rounded-2xl border border-line bg-card/95 p-4 shadow-lift backdrop-blur sm:left-auto sm:right-5 sm:bottom-5"
          initial={{ y: 60, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 60, opacity: 0 }} transition={{ type: 'spring', stiffness: 300, damping: 28 }}>
          <div className="flex gap-3">
            <motion.span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gold-soft text-gold-deep"
              animate={{ rotate: [0, -14, 12, -8, 0] }} transition={{ duration: 0.9, delay: 0.4 }}>
              <Bell className="h-5 w-5" aria-hidden />
            </motion.span>
            <div className="min-w-0">
              <p className="text-sm font-semibold">{state === 'on' ? 'Notifications are on' : 'Get draw alerts'}</p>
              <p className="mt-0.5 text-xs text-muted">
                {state === 'on' ? 'We’ll tell you about new draws, results and events.'
                  : state === 'denied' ? 'Notifications are blocked. You can allow them in your browser settings.'
                  : state === 'error' ? 'Couldn’t turn on notifications. Please try again later.'
                  : 'Know when new draws open, results are published and events start.'}
              </p>
              {(state === 'idle' || state === 'busy') && (
                <div className="mt-3 flex gap-2">
                  <button type="button" onClick={allow} disabled={state === 'busy'} className="h-8 rounded-full bg-gold px-4 text-xs font-bold text-navy hover:bg-gold-deep hover:text-white disabled:opacity-60">{state === 'busy' ? 'Turning on…' : 'Allow'}</button>
                  <button type="button" onClick={later} className="h-8 rounded-full px-3 text-xs font-semibold text-muted hover:text-ink">Not now</button>
                </div>
              )}
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
