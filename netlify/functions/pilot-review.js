/**
 * The review surface for a drafted pilot reply.
 *
 * GET  /pilot-review?t=<token>  the draft, the figures and an edit box
 * POST same URL                 sends it, once, and records what went
 *
 * Deliberately not inside app.ventureosai.com: that is the customer's
 * product and should not carry the sales desk or be coupled to its
 * deploys. The token is single use and expires, because a link can leak
 * through forwarding, scanners and history in ways a mailbox does not.
 */
import { getStore } from '@netlify/blobs';
import crypto from 'node:crypto';
import { shape, draft, draftHtml, subjectFor, money, SETUP_MARK,
         bankMissing, BANK_FIELDS } from './_pilotreply.js';
import { shell, paras, esc, textShell, INK, SLATE, EMERALD } from './_email.js';

const SITE_URL   = process.env.SITE_URL   || 'https://ventureosai.com';
const FROM_EMAIL = process.env.FROM_EMAIL || 'VentureOS AI <hello@ventureosai.com>';
const { RESEND_API_KEY, CONFIRM_SECRET } = process.env;

const SITE_ID = process.env.NETLIFY_SITE_ID || process.env.SITE_ID;
const BLOBS_TOKEN = process.env.NETLIFY_BLOBS_TOKEN;
const openStore = () =>
  SITE_ID && BLOBS_TOKEN
    ? getStore({ name: 'waitlist', siteID: SITE_ID, token: BLOBS_TOKEN })
    : getStore({ name: 'waitlist' });

const TTL_MS = 72 * 60 * 60 * 1000;

export const keyFor = (id) => `pilotdraft/${id}`;

/** Signed so a guessed id is worthless without the secret. */
export function sign(id) {
  return crypto.createHmac('sha256', CONFIRM_SECRET || 'unset')
    .update(`pilot:${id}`).digest('base64url').slice(0, 32);
}
export const tokenFor = (id) => `${id}.${sign(id)}`;
export function readToken(t) {
  const [id, sig] = String(t || '').split('.');
  if (!id || !sig) return null;
  const want = sign(id);
  if (sig.length !== want.length) return null;
  return crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(want)) ? id : null;
}

/* Branded like the rest of VentureOS AI. This page was plain: correct,
   and anonymous. It is a VentureOS AI surface and carries the mark, the
   rule and the company line like everything else — the logo as the same
   hosted PNG the emails use, so there is one file to change. */
const page = (title, inner) => `<!DOCTYPE html><html lang="en"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow,noarchive">
<link rel="icon" href="${SITE_URL}/favicon.svg">
<title>${esc(title)} · VentureOS AI</title>
<style>
  :root{--ink:${INK};--slate:${SLATE};--emerald:${EMERALD};--line:#DCE3EB;--paper:#F5F7FA}
  *{box-sizing:border-box}
  body{margin:0;background:var(--paper);color:var(--ink);
    font:15px/1.6 -apple-system,'Segoe UI',Helvetica,Arial,sans-serif;padding:22px 14px}
  .shell{max-width:820px;margin:0 auto}
  .mast{display:flex;align-items:center;gap:14px;margin:0 0 14px}
  .mast img{display:block;width:170px;height:40px}
  .rule{height:3px;width:54px;background:var(--emerald);border-radius:2px;margin:0 0 18px}
  .card{background:#fff;border:1px solid var(--line);border-radius:12px;padding:26px}
  .legal{max-width:820px;margin:18px auto 0;font-size:12px;line-height:1.6;color:var(--slate)}
  .legal a{color:var(--slate)}
  h1{font-size:21px;margin:0 0 4px}
  .sub{color:var(--slate);font-size:13.5px;margin:0 0 20px}
  .figs{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px;margin:0 0 20px}
  .fig{border:1px solid var(--line);border-radius:9px;padding:11px 13px;background:var(--paper)}
  .fig b{display:block;font:600 11px/1.4 ui-monospace,Menlo,monospace;letter-spacing:.08em;
    color:var(--slate);text-transform:uppercase}
  .fig span{font-size:17px;font-weight:600}
  textarea{width:100%;min-height:430px;padding:15px;border:1px solid var(--line);border-radius:9px;
    font:14px/1.7 ui-monospace,Menlo,monospace;resize:vertical;color:var(--ink)}
  .warn{border:1px solid #D97706;background:#FFFBEB;border-radius:9px;padding:13px 15px;margin:0 0 18px}
  .warn b{color:#92400E}
  .row{display:flex;gap:12px;align-items:center;flex-wrap:wrap;margin-top:16px}
  button{background:var(--ink);color:#fff;border:0;border-radius:8px;padding:13px 26px;
    font-size:15px;font-weight:600;cursor:pointer}
  button[disabled]{background:#9AA7B6;cursor:not-allowed}
  .note{color:var(--slate);font-size:13px}
  .done{border:1px solid var(--emerald);background:#ECFDF5;border-radius:9px;padding:15px}
</style></head><body>
<div class="shell">
  <div class="mast">
    <a href="${SITE_URL}/"><img src="${SITE_URL}/assets/email-logo.png"
       width="170" height="40" alt="VentureOS AI"></a>
  </div>
  <div class="rule"></div>
  <div class="card">${inner}</div>
  <p class="legal">
    Internal review surface &mdash; not indexed, and the link works once.
    VentureOS AI is a product of Sceamdo Technologies Ltd, registered in England and
    Wales, company number 07955856, registered office Office 498, Unit 5, 399&ndash;405
    Oxford Street, Mayfair, London W1C 2BU. Data controller ICO registration ZC297465.
  </p>
</div>
</body></html>`;

/* A Response, not { statusCode, headers, body }. Exporting a default
   handler with a config makes this a v2 function, and a v2 handler that
   returns the v1 Lambda object is not a valid response — Netlify answers
   502 and the page never renders. The input side was already v2
   (request.url, request.method, request.text()); only this was v1. */
const reply = (html, status = 200) => new Response(html, {
  status,
  headers: { 'Content-Type': 'text/html; charset=utf-8',
             'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow' }
});

const gone = (msg) => reply(page('Not available',
  `<h1>Not available</h1><p class="sub">${esc(msg)}</p>`), 410);

export default async (request) => {
  try {
    const url = new URL(request.url);
    const id = readToken(url.searchParams.get('t'));
    if (!id) return gone('That link is not valid.');

    const store = openStore();
    const rec = await store.get(keyFor(id), { type: 'json' });
    if (!rec) return gone('That draft no longer exists.');
    if (rec.sent_at) return gone(`This reply was already sent on ${new Date(rec.sent_at).toUTCString()}.`);
    if (Date.now() - new Date(rec.created_at).getTime() > TTL_MS)
      return gone('That link has expired. Reply to the notification email instead.');

    const sh = shape(rec.founders);

    if (request.method === 'POST') {
      const form = new URLSearchParams(await request.text());
      const body = String(form.get('body') || '').trim();
      if (!body) return gone('Nothing to send.');
      if (body.includes(SETUP_MARK))
        return reply(page('Setup fee not set',
          `<h1>The setup fee is still unset</h1>
           <p class="sub">The draft carries ${esc(SETUP_MARK)}. Nothing was sent.
           Go back, replace it with a figure, and send again.</p>`), 400);

      if (!RESEND_API_KEY) return gone('Mail is not configured.');
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: { Authorization: `Bearer ${RESEND_API_KEY}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          from: FROM_EMAIL, to: [rec.email], reply_to: 'hello@ventureosai.com',
          subject: rec.subject, html: draftHtml(body), text: textShell(body)
        })
      });
      if (!res.ok) {
        const t = await res.text();
        console.error('pilot reply send failed:', res.status, t);
        return reply(page('Not sent', `<h1>It did not send</h1>
          <p class="sub">The mail service refused it. Nothing was sent and the link still works.</p>
          <pre class="note">${esc(t.slice(0, 300))}</pre>`), 502);
      }
      await store.setJSON(keyFor(id), { ...rec, sent_at: new Date().toISOString(), sent_body: body });
      return reply(page('Sent', `<h1>Sent</h1>
        <div class="done">The reply has gone to <b>${esc(rec.email)}</b>. This link is now closed.</div>`));
    }

    const figs = [];
    if (sh.known && sh.withinLadder) {
      figs.push(['Package', sh.package], ['Annual', money(sh.annual)],
                ['Pilot (90 days)', money(sh.pilot)], ['Balance on convert', money(sh.balance)],
                ['Per venture', money(sh.perVenture)],
                ['Setup', sh.setupApproved ? money(sh.setup) : 'not approved at this tier']);
    } else if (sh.known) {
      figs.push(['Founders given', sh.founders.toLocaleString('en-GB')],
                ['Rate', money(sh.ratePerVenture) + ' / venture'],
                ['Setup', money(sh.setup)],
                ['If that is annual volume', money(sh.indicativeAnnualIfVentures)],
                ['— pilot would be', money(sh.indicativePilotIfVentures)]);
    } else {
      figs.push(['Volume', 'not given']);
    }

    /* A list, not a chain. Two of these can be true at once — an
       above-ladder enquiry with the bank details unset — and the old
       ternary could only ever show the first. The setup-fee branch it
       also carried is gone: the fee is computed now, so the condition
       could never fire. */
    const warns = [];
    if (!sh.known)
      warns.push(`<b>No usable number was submitted.</b> The draft asks for the annual
        volume instead of quoting one.`);
    else if (!sh.withinLadder)
      warns.push(`<b>Above the published ladder.</b> The indicative totals beside are for
        you only and are <i>not</i> in the draft: they assume the founder count is the
        annual venture count, which the form does not ask. The draft commits to the rate
        and asks the question.`);

    /* The draft drops the account block when the details are unset and
       falls back to "sent with the invoice" — legitimate output, and
       therefore silent. A configuration change would otherwise show up
       only as a quietly shorter email. Warned, not blocked: sending
       without the block is a reasonable thing to do on purpose. */
    const missingBank = bankMissing();
    if (missingBank.length)
      warns.push(`<b>The account details are not in this draft.</b>
        ${missingBank.length === BANK_FIELDS.length
          ? 'None of the bank variables are set on the site.'
          : 'These are unset: ' + missingBank.map(esc).join(', ') + '.'}
        The draft says the details follow with the invoice, which is legitimate — send it
        if that is what you want. If you expected the account block, the variables are not
        reaching the function.`);

    const warn = warns.map((w) => `<div class="warn">${w}</div>`).join('');

    return reply(page('Pilot reply', `
      <h1>${esc(rec.organisation || rec.email)}</h1>
      <p class="sub">${esc(rec.country || 'country not given')} ·
        ${esc(String(rec.founders ?? 'no number'))} founders ·
        requested ${esc(new Date(rec.created_at).toUTCString())} ·
        replying to <b>${esc(rec.email)}</b></p>
      <div class="figs">${figs.map(([k, v]) =>
        `<div class="fig"><b>${esc(k)}</b><span>${esc(v)}</span></div>`).join('')}</div>
      ${warn}
      <form method="POST">
        <textarea name="body" spellcheck="true">${esc(rec.body)}</textarea>
        <div class="row">
          <button type="submit">Approve and send to ${esc(rec.email)}</button>
          <span class="note">Subject: ${esc(rec.subject)} · the branded shell is applied on send</span>
        </div>
      </form>`));
  } catch (err) {
    console.error('pilot-review failed:', err);
    return gone('Something went wrong.');
  }
};

export const config = { path: '/pilot-review' };
