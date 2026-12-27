/**
 * Fires automatically whenever the "waitlist" form is submitted.
 * Stores the submission as PENDING and emails the person a confirmation link.
 * Nothing is counted as a real signup until they click that link.
 */
import { getStore } from '@netlify/blobs';
import crypto from 'node:crypto';

const SITE_URL   = process.env.SITE_URL   || 'https://ventureosai.com';
const FROM_EMAIL = process.env.FROM_EMAIL || 'VentureOS AI <hello@ventureosai.com>';
const { RESEND_API_KEY, CONFIRM_SECRET } = process.env;

// Netlify Blobs is meant to configure itself inside functions, but on some sites
// it does not. If NETLIFY_SITE_ID and NETLIFY_BLOBS_TOKEN are set we pass them
// explicitly; otherwise we fall back to the automatic wiring.
const SITE_ID = process.env.NETLIFY_SITE_ID || process.env.SITE_ID;
const BLOBS_TOKEN = process.env.NETLIFY_BLOBS_TOKEN;
const openStore = (opts = {}) =>
  SITE_ID && BLOBS_TOKEN
    ? getStore({ name: 'waitlist', siteID: SITE_ID, token: BLOBS_TOKEN, ...opts })
    : getStore({ name: 'waitlist', ...opts });


const esc = (s) => String(s == null ? '' : s)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/* The confirmation email is the first thing either kind of enquirer reads.
   An ambassador is one click from a code, not from a five-day wait. */
const AMB_LINE_HTML = 'Confirm your email address and your ambassador code is issued straight away &mdash; it arrives in this inbox, with the link to share.';
const INST_LINE_HTML = 'Thanks for contacting VentureOS AI. Confirm your email address and your enquiry reaches us &mdash; a named person will reply to you directly, not an autoresponder.';
/* A pilot and a deployment are different asks and get different replies. */
const PILOT_LINE_HTML = 'Thanks for asking about the ninety-day institutional pilot. Confirm your email address and it reaches us &mdash; a named person replies with a schedule priced to the country and the number of founders you gave, not an autoresponder.';

function emailHtml(firstName, link, isAmbassador, isPilot) {
  const hi = firstName ? `Hi ${esc(firstName)},` : 'Hi,';
  return `<!DOCTYPE html><html><body style="margin:0;padding:0;background:#F5F7FA;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F5F7FA;padding:32px 16px;">
<tr><td align="center">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:540px;background:#FFFFFF;border:1px solid #DCE3EB;border-radius:12px;overflow:hidden;font-family:-apple-system,'Segoe UI',Helvetica,Arial,sans-serif;">
    <tr><td style="background:#0B1220;padding:16px 24px;">
      <span style="color:#FFFFFF;font-size:13px;letter-spacing:2px;font-family:monospace;">VENTUREOS&nbsp;AI</span>
    </td></tr>
    <tr><td style="padding:32px 24px 8px;">
      <h1 style="margin:0 0 16px;font-size:22px;line-height:1.3;color:#0A1020;">${isAmbassador ? 'One click and your code is issued' : (isPilot ? 'One click and your pilot request reaches us' : 'One click and your enquiry reaches us')}</h1>
      <p style="margin:0 0 16px;font-size:15px;line-height:1.65;color:#1E293B;">${hi}</p>
      <p style="margin:0 0 24px;font-size:15px;line-height:1.65;color:#1E293B;">
        ${isAmbassador ? AMB_LINE_HTML : (isPilot ? PILOT_LINE_HTML : INST_LINE_HTML)}
      </p>
      <table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 0 24px;">
        <tr><td style="background:#0A1020;border-radius:6px;">
          <a href="${link}" style="display:inline-block;padding:14px 26px;color:#FFFFFF;font-size:15px;font-weight:600;text-decoration:none;">Confirm my email</a>
        </td></tr>
      </table>
      <p style="margin:0 0 8px;font-size:13px;line-height:1.6;color:#5A6B80;">
        If the button doesn't work, paste this into your browser:
      </p>
      <p style="margin:0 0 24px;font-size:12px;line-height:1.6;color:#047857;word-break:break-all;">${link}</p>
      <p style="margin:0 0 8px;font-size:13px;line-height:1.6;color:#5A6B80;">
        This link expires in 7 days. If you didn't sign up, ignore this email &mdash; we won't contact you again and the record is deleted automatically.
      </p>
    </td></tr>
    <tr><td style="padding:20px 24px 28px;border-top:1px solid #EDF1F6;">
      <p style="margin:0;font-size:12px;line-height:1.6;color:#8496AA;">
        VentureOS AI is operated by Sceamdo Technologies Ltd, London, United Kingdom.<br>
        <a href="${SITE_URL}/privacy/" style="color:#5A6B80;">Privacy Policy</a> &nbsp;&middot;&nbsp;
        <a href="${SITE_URL}/terms/" style="color:#5A6B80;">Terms of Use</a>
      </p>
    </td></tr>
  </table>
</td></tr></table>
</body></html>`;
}

function emailText(firstName, link, isAmbassador, isPilot) {
  return `${firstName ? 'Hi ' + firstName + ',' : 'Hi,'}

Thanks for contacting VentureOS AI.

${isAmbassador
  ? `Confirm your email address and your ambassador code is issued straight
away. It arrives in this inbox, with the link to share.`
  : (isPilot
    ? `Confirm your email address and your pilot request reaches us. A named
person replies with a schedule priced to the country and the number of
founders you gave, not an autoresponder.`
    : `Confirm your email address and your enquiry reaches us. A named person
will reply to you directly, not an autoresponder.`)}

Confirm here:
${link}

This link expires in 7 days. If you didn't sign up, ignore this email - we won't contact you again and the record is deleted automatically.

VentureOS AI, operated by Sceamdo Technologies Ltd, London, United Kingdom.
${SITE_URL}/privacy/`;
}

export const handler = async (event) => {
  try {
    if (!RESEND_API_KEY || !CONFIRM_SECRET) {
      console.error('Missing RESEND_API_KEY or CONFIRM_SECRET environment variable.');
      return { statusCode: 500, body: 'Server not configured' };
    }

    const data = JSON.parse(event.body).payload.data || {};

    // Honeypot: a bot filled the hidden field. Drop it silently.
    if (data['bot-field']) {
      console.log('Honeypot triggered, submission ignored.');
      return { statusCode: 200, body: 'ok' };
    }

    const email = String(data.email || '').trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
      console.error('Invalid email in submission, nothing sent.');
      return { statusCode: 200, body: 'ok' };
    }

    // Signed, single-use token. Signature stops anyone guessing IDs.
    const id = crypto.randomBytes(16).toString('hex');
    const sig = crypto.createHmac('sha256', CONFIRM_SECRET).update(id).digest('hex').slice(0, 32);
    const link = `${SITE_URL}/confirm?t=${id}.${sig}`;

    const store = openStore();
    const isAmbassador = String(data.role || '').toLowerCase() === 'ambassador';
    /* The pilot has a form of its own on /pilot/, so it arrives under its
       own form name as well as carrying the field. Either identifies it. */
    const isPilot = !isAmbassador &&
      (String(data.enquiry || '').toLowerCase() === 'pilot' ||
       String(data['form-name'] || '').toLowerCase() === 'pilot');

    await store.setJSON(`pending/${id}`, {
      ...data,
      email,
      created_at: new Date().toISOString()
    });

    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${RESEND_API_KEY}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        from: FROM_EMAIL,
        to: [email],
        subject: isAmbassador
          ? 'Confirm your email and your ambassador code is issued'
          : (isPilot ? 'Confirm your institutional pilot request' : 'Confirm your VentureOS AI enquiry'),
        html: emailHtml(data.first_name, link, isAmbassador, isPilot),
        text: emailText(data.first_name, link, isAmbassador, isPilot)
      })
    });

    if (!res.ok) {
      console.error('Resend rejected the send:', res.status, await res.text());
      return { statusCode: 502, body: 'Email send failed' };
    }

    console.log('Confirmation email sent to', email);

    // Housekeeping: drop pending records nobody confirmed within 7 days, so
    // unconfirmed personal data does not accumulate indefinitely.
    try {
      const cutoff = Date.now() - 7 * 24 * 60 * 60 * 1000;
      const { blobs } = await store.list({ prefix: 'pending/' });
      for (const b of blobs) {
        const rec = await store.get(b.key, { type: 'json' });
        if (rec && new Date(rec.created_at).getTime() < cutoff) {
          await store.delete(b.key);
          console.log('Swept expired pending record:', b.key);
        }
      }
    } catch (sweepErr) {
      console.error('Sweep failed (non-fatal):', sweepErr);
    }

    return { statusCode: 200, body: 'ok' };
  } catch (err) {
    console.error('submission-created failed:', err);
    return { statusCode: 500, body: 'error' };
  }
};
