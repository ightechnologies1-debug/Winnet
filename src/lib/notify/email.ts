import 'server-only';
import { env, serverEnv } from '@/lib/env';

/** Sends a transactional email via Resend if configured. Returns false when skipped. */
export async function sendEmail(to: string, subject: string, text: string, link?: string | null) {
  const { resendKey, emailFrom } = serverEnv();
  if (!resendKey) return false;
  const url = link ? new URL(link, env.siteUrl).toString() : null;
  const html = `<div style="font-family:Arial,sans-serif;max-width:560px;margin:auto;color:#0E1A35">
    <h2 style="margin:0 0 12px">${escapeHtml(subject)}</h2>
    <p style="line-height:1.6">${escapeHtml(text)}</p>
    ${url ? `<p><a href="${url}" style="background:#C9A227;color:#0E1A35;padding:10px 18px;border-radius:999px;text-decoration:none;font-weight:bold">Open Winnet</a></p>` : ''}
    <p style="color:#6b7280;font-size:12px;margin-top:24px">Play responsibly. Manage notifications in Account Settings.</p></div>`;
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${resendKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: emailFrom, to, subject, text: url ? `${text}\n\n${url}` : text, html }),
  });
  return res.ok;
}

export async function sendSms(to: string, body: string) {
  const { sid, token, from } = serverEnv().twilio;
  if (!sid || !token || !from) return false;
  const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, {
    method: 'POST',
    headers: { Authorization: 'Basic ' + Buffer.from(`${sid}:${token}`).toString('base64'), 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ To: to, From: from, Body: body.slice(0, 320) }),
  });
  return res.ok;
}

function escapeHtml(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
}
