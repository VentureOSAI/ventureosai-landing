/**
 * Handles the click on the confirmation link.
 * Verifies the signed token, promotes the record from pending to confirmed,
 * notifies you, and redirects the person to /confirmed/.
 */
import { getStore } from '@netlify/blobs';
import crypto from 'node:crypto';

const SITE_URL    = process.env.SITE_URL    || 'https://ventureosai.com';
const FROM_EMAIL  = process.env.FROM_EMAIL  || 'VentureOS AI <hello@ventureosai.com>';
const ADMIN_EMAIL = process.env.ADMIN_EMAIL || 'hello@ventureosai.com';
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


const MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

const go = (status) => ({
  statusCode: 302,
  headers: { Location: `/confirmed/?s=${status}`, 'Cache-Control': 'no-store' },
  body: ''
});

// Blob-safe key derived from the email address.
const keyFor = (email) =>
  'confirmed/' + Buffer.from(email, 'utf8').toString('base64url');

const esc = (s) => String(s == null ? '' : s)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

const LABELS = {
  first_name: 'First name', last_name: 'Last name', email: 'Email',
  role: 'Role', country: 'Country', dial_code: 'Dial code', phone: 'Phone',
  organisation: 'Organisation', deployment_scale: 'Deployment scale',
  sector: 'Sector', timeline: 'Timeline', referral_code: 'Referral code',
  submitted_at: 'Submitted at', source: 'Source'
};

export const handler = async (event) => {
  try {
    if (!CONFIRM_SECRET) {
      console.error('Missing CONFIRM_SECRET environment variable.');
      return go('error');
    }

    const token = (event.queryStringParameters || {}).t || '';
    const [id, sig] = token.split('.');
    if (!id || !sig || !/^[a-f0-9]{32}$/.test(id) || !/^[a-f0-9]{32}$/.test(sig)) {
      return go('invalid');
    }

    const expected = crypto.createHmac('sha256', CONFIRM_SECRET)
      .update(id).digest('hex').slice(0, 32);
    const a = Buffer.from(sig), b = Buffer.from(expected);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return go('invalid');

    const store = openStore({ consistency: 'strong' });
    const record = await store.get(`pending/${id}`, { type: 'json' });

    if (!record) {
      // Already used, or expired and swept. Both are fine from the visitor's side.
      return go('already');
    }

    if (Date.now() - new Date(record.created_at).getTime() > MAX_AGE_MS) {
      await store.delete(`pending/${id}`);
      return go('expired');
    }

    const confirmed = { ...record, confirmed_at: new Date().toISOString() };
    delete confirmed['bot-field'];
    delete confirmed['form-name'];

    await store.setJSON(keyFor(record.email), confirmed);
    await store.delete(`pending/${id}`);

    // Notify you. Only confirmed, real people reach your inbox.
    if (RESEND_API_KEY) {
      const rows = Object.keys(LABELS)
        .filter((k) => confirmed[k])
        .map((k) => `<tr><td style="padding:6px 12px;border:1px solid #DCE3EB;font-family:monospace;font-size:12px;color:#5A6B80;">${LABELS[k]}</td><td style="padding:6px 12px;border:1px solid #DCE3EB;font-size:14px;color:#0A1020;">${esc(confirmed[k])}</td></tr>`)
        .join('');

      /* Founders subscribe in the app; every form submission is now an
         institutional or ambassador enquiry, so there is no second branch. */
      const subject = `PILOT ENQUIRY — ${confirmed.organisation || ''} — ${confirmed.first_name || ''} ${confirmed.last_name || ''}`.replace(/ — +—/g, ' —').trim();

      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${RESEND_API_KEY}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          from: FROM_EMAIL,
          to: [ADMIN_EMAIL],
          reply_to: confirmed.email,
          subject,
          html: `<div style="font-family:-apple-system,'Segoe UI',Helvetica,Arial,sans-serif;">
<p style="font-size:15px;color:#0A1020;">Confirmed signup (double opt-in complete).</p>
<table cellpadding="0" cellspacing="0" style="border-collapse:collapse;">${rows}</table>
<p style="font-size:13px;color:#5A6B80;margin-top:16px;">Reply to this email to reach them directly.</p></div>`
        })
      });
      if (!res.ok) console.error('Admin notify failed:', res.status, await res.text());
    }

    console.log('Confirmed:', record.email);
    return go('ok');
  } catch (err) {
    console.error('confirm failed:', err);
    return go('error');
  }
};
