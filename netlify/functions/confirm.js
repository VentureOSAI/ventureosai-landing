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

const go = (status, extra = '') => ({
  statusCode: 302,
  headers: { Location: `/confirmed/?s=${status}${extra}`, 'Cache-Control': 'no-store' },
  body: ''
});

// Blob-safe key derived from the email address.
const keyFor = (email) =>
  'confirmed/' + Buffer.from(email, 'utf8').toString('base64url');

const esc = (s) => String(s == null ? '' : s)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/* ── the ambassador's code ─────────────────────────────────────────────
   Issued the moment somebody confirms their address, because a code
   costs nothing: it credits an ambassador only if a founder they
   introduced goes on to pay. An approval queue would buy us nothing and
   cost the momentum of a community leader who has just read the post.

   Derived from the email rather than generated at random, so confirming
   twice returns the same code and one person cannot mint a handful by
   submitting the form again. The alphabet leaves out the characters
   people mishear or mistype when reading a code down a phone. */
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function codeFor(email) {
  const h = crypto.createHmac('sha256', CONFIRM_SECRET || 'vosai')
    .update(String(email).trim().toLowerCase()).digest();
  let out = '';
  for (let i = 0; i < 4; i++) out += CODE_ALPHABET[h[i] % CODE_ALPHABET.length];
  return `VOSAI-${out}`;
}

/* What an ambassador receives, immediately, in place of the reply written
   for an institutional evaluator. */
function ambassadorEmail({ first, code, link }) {
  const hi = first ? `Hi ${esc(first)},` : 'Hi,';
  return `<div style="font-family:-apple-system,'Segoe UI',Helvetica,Arial,sans-serif;max-width:560px;">
<p style="font-size:15px;color:#0A1020;">${hi}</p>
<p style="font-size:15px;color:#0A1020;">Here is your ambassador code. It works now &mdash; there is nothing to wait for.</p>
<p style="font-family:monospace;font-size:24px;letter-spacing:2px;color:#0A1020;background:#F1F5F9;
   border:1px solid #DCE3EB;border-radius:8px;padding:14px 18px;text-align:center;margin:18px 0;">${esc(code)}</p>
<p style="font-size:15px;color:#0A1020;"><b>Your link.</b> Share this rather than the plain address. A founder who
arrives through it and goes on to subscribe is credited to you, whether they
start on the website or in the app.</p>
<p style="font-size:14px;color:#0A1020;background:#F1F5F9;border:1px solid #DCE3EB;border-radius:8px;
   padding:12px 14px;word-break:break-all;"><a href="${esc(link)}">${esc(link)}</a></p>
<p style="font-size:15px;color:#0A1020;"><b>Introducing someone.</b> The thing that works is not a broadcast. Pick five
people who have told you about a business they never built, and send one of them
a single line: is that idea still alive, and will you give me twenty minutes this
week? Send them your link once they say yes.</p>
<p style="font-size:15px;color:#0A1020;"><b>A walkthrough for your group.</b> Reply to this email with two or three
times that suit you in the next fortnight and we will run one for your cohort,
with the founders on the call.</p>
<p style="font-size:15px;color:#0A1020;">Nobody is paid for recruiting, and the code costs you nothing. What it does,
how long it lasts and how to end it are set out in the
<a href="${esc(SITE_URL)}/ambassadors/">Ambassador Terms</a> &mdash; they are short.</p>
<p style="font-size:15px;color:#0A1020;">When you post about this, say that you are an ambassador. That is all the
disclosure anyone needs, and there is no payment to declare.</p>
<p style="font-size:15px;color:#0A1020;">&mdash; Mohammad Bukkar<br>
<span style="color:#5A6B80;">Founder, VentureOS AI</span></p>
</div>`;
}

const LABELS = {
  first_name: 'First name', last_name: 'Last name', email: 'Email',
  role: 'Role', ambassador_code: 'Ambassador code',
  founders_estimate: 'Founders on the pilot', outcome_owner: 'Owns the outcome', enquiry: 'Enquiry type', country: 'Country', dial_code: 'Dial code', phone: 'Phone',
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

    /* A community leader and a ministry want different things. The leader
       wants their code; the ministry wants a considered reply. Both used
       to get the second one. */
    const isAmbassador = String(confirmed.role || '').toLowerCase() === 'ambassador';
    if (isAmbassador) {
      confirmed.ambassador_code = codeFor(confirmed.email);
      confirmed.code_issued_at = confirmed.confirmed_at;
    }

    await store.setJSON(keyFor(record.email), confirmed);
    await store.delete(`pending/${id}`);

    /* The code goes to the ambassador straight away. Until now the only
       email on confirmation went to us, so somebody who asked for a code
       received nothing at all. */
    if (isAmbassador && RESEND_API_KEY) {
      const link = `${SITE_URL}/?ref=${encodeURIComponent(confirmed.ambassador_code)}`;
      try {
        const sent = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${RESEND_API_KEY}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            from: FROM_EMAIL,
            to: [confirmed.email],
            reply_to: ADMIN_EMAIL,
            subject: `Your ambassador code: ${confirmed.ambassador_code}`,
            html: ambassadorEmail({
              first: confirmed.first_name,
              code: confirmed.ambassador_code,
              link
            })
          })
        });
        if (!sent.ok) console.error('Ambassador email failed:', sent.status, await sent.text());
      } catch (e) {
        /* Their code is stored and we are told about them either way, so a
           failed send is worth knowing about but must not lose the signup. */
        console.error('Ambassador email threw:', e && e.message);
      }
    }

    // Notify you. Only confirmed, real people reach your inbox.
    if (RESEND_API_KEY) {
      const rows = Object.keys(LABELS)
        .filter((k) => confirmed[k])
        .map((k) => `<tr><td style="padding:6px 12px;border:1px solid #DCE3EB;font-family:monospace;font-size:12px;color:#5A6B80;">${LABELS[k]}</td><td style="padding:6px 12px;border:1px solid #DCE3EB;font-size:14px;color:#0A1020;">${esc(confirmed[k])}</td></tr>`)
        .join('');

      /* Founders subscribe in the app, so every submission is one of three
         things. The pilot has its own form on /pilot/ and arrives either
         under that form name or carrying the field; a deployment is the
         form on the homepage. The subject says which, because the reply
         each one needs is different. */
      const isPilot = !isAmbassador &&
        (String(confirmed.enquiry || '').toLowerCase() === 'pilot' ||
         String(confirmed['form-name'] || '').toLowerCase() === 'pilot');
      const who = `${confirmed.organisation || ''} — ${confirmed.first_name || ''} ${confirmed.last_name || ''}`;
      const subject = (isAmbassador
        ? `AMBASSADOR ${confirmed.ambassador_code} — ${who}`
        : isPilot
          ? `PILOT REQUEST — ${confirmed.country || ''} — ${who}`
          : `DEPLOYMENT ENQUIRY — ${confirmed.package || 'unspecified'} — ${who}`
      ).replace(/ — +—/g, ' —').trim();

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
<p style="font-size:15px;color:#0A1020;">Confirmed signup (double opt-in complete).${isAmbassador
  ? ` Their code <b>${esc(confirmed.ambassador_code)}</b> has been issued and emailed to them. They may reply here with walkthrough times.`
  : ''}</p>
<table cellpadding="0" cellspacing="0" style="border-collapse:collapse;">${rows}</table>
<p style="font-size:13px;color:#5A6B80;margin-top:16px;">Reply to this email to reach them directly.</p></div>`
        })
      });
      if (!res.ok) console.error('Admin notify failed:', res.status, await res.text());
    }

    console.log('Confirmed:', record.email, isAmbassador ? `(ambassador ${confirmed.ambassador_code})` : '');
    return go('ok', isAmbassador ? '&r=amb' : '');
  } catch (err) {
    console.error('confirm failed:', err);
    return go('error');
  }
};
