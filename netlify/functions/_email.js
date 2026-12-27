/**
 * One branded shell for every email the site sends.
 *
 * Before this, the emails were unstyled HTML fragments and the admin
 * notification was a bare table — nothing carried the mark. Built as a
 * table with inline styles because that is what Outlook renders; a
 * stylesheet, a flex row or a grid is discarded there.
 *
 * The logo is a hosted PNG, not the site's SVG: Gmail, Outlook and most
 * desktop clients drop inline SVG entirely, so the mark would simply be
 * absent in the places it most needs to appear. assets/email-logo.png is
 * rendered from the same header logo at twice its display width so it
 * stays sharp on a retina screen.
 */

const SITE = process.env.SITE_URL || 'https://ventureosai.com';

export const INK = '#0A1020';
export const SLATE = '#40536A';
export const EMERALD = '#10B981';
const LINE = '#DCE3EB';
const PAPER = '#F5F7FA';

export const esc = (s) => String(s == null ? '' : s)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;');

/** Plain text, escaped and wrapped in paragraphs, for model-free bodies. */
export const paras = (text) => String(text).trim().split(/\n{2,}/)
  .map((p) => `<p style="margin:0 0 16px;font-size:15px;line-height:1.65;color:${INK};">${
    esc(p).replace(/\n/g, '<br>')}</p>`).join('');

/**
 * @param heading    the one line at the top of the card
 * @param bodyHtml   the content, already HTML
 * @param preheader  the grey line clients show beside the subject
 */
export function shell({ heading, bodyHtml, preheader = '' }) {
  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(heading || 'VentureOS AI')}</title></head>
<body style="margin:0;padding:0;background:${PAPER};">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;">${esc(preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"
       style="background:${PAPER};padding:24px 12px;">
  <tr><td align="center">
    <table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0"
           style="width:600px;max-width:100%;background:#FFFFFF;border:1px solid ${LINE};border-radius:10px;">
      <tr><td style="padding:26px 30px 0;">
        <a href="${SITE}/" style="text-decoration:none;">
          <img src="${SITE}/assets/email-logo.png" width="190" height="45" alt="VentureOS AI"
               style="display:block;border:0;outline:none;width:190px;height:45px;">
        </a>
      </td></tr>
      <tr><td style="padding:18px 30px 0;">
        <div style="height:3px;background:${EMERALD};border-radius:2px;width:54px;"></div>
      </td></tr>
      ${heading ? `<tr><td style="padding:18px 30px 0;">
        <h1 style="margin:0;font-size:21px;line-height:1.3;color:${INK};
                   font-family:-apple-system,'Segoe UI',Helvetica,Arial,sans-serif;">${esc(heading)}</h1>
      </td></tr>` : ''}
      <tr><td style="padding:16px 30px 26px;font-family:-apple-system,'Segoe UI',Helvetica,Arial,sans-serif;">
        ${bodyHtml}
      </td></tr>
      <tr><td style="padding:0 30px;"><div style="height:1px;background:${LINE};"></div></td></tr>
      <tr><td style="padding:18px 30px 26px;font-family:-apple-system,'Segoe UI',Helvetica,Arial,sans-serif;
                     font-size:12px;line-height:1.6;color:${SLATE};">
        <p style="margin:0 0 8px;">
          <a href="${SITE}/privacy/" style="color:${SLATE};">Privacy</a> &middot;
          <a href="${SITE}/terms/" style="color:${SLATE};">Terms</a> &middot;
          <a href="${SITE}/pilot/" style="color:${SLATE};">Institutional pilots</a> &middot;
          <a href="${SITE}/compare/" style="color:${SLATE};">How we compare</a>
        </p>
        <p style="margin:0;">
          VentureOS AI is a product of Sceamdo Technologies Ltd, registered in England and
          Wales, company number 07955856, registered office Office 498, Unit 5,
          399&ndash;405 Oxford Street, Mayfair, London W1C 2BU. Data controller ICO
          registration ZC297465.
        </p>
      </td></tr>
    </table>
  </td></tr>
</table>
</body></html>`;
}

/** A primary button that survives Outlook, which ignores padding on <a>. */
export const button = (href, label) =>
  `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:6px 0 18px;">
     <tr><td align="center" bgcolor="${INK}" style="border-radius:8px;">
       <a href="${href}" style="display:inline-block;padding:13px 26px;font-size:15px;font-weight:600;
          color:#FFFFFF;text-decoration:none;font-family:-apple-system,'Segoe UI',Helvetica,Arial,sans-serif;">${esc(label)}</a>
     </td></tr></table>`;

/** The field table used in the notifications. */
export const fieldTable = (pairs) =>
  `<table role="presentation" cellpadding="0" cellspacing="0" border="0"
          style="border-collapse:collapse;width:100%;margin:4px 0 8px;">${
    pairs.map(([k, v]) => `<tr>
      <td style="padding:7px 12px;border:1px solid ${LINE};background:${PAPER};
                 font-family:ui-monospace,Menlo,monospace;font-size:11.5px;color:${SLATE};
                 white-space:nowrap;">${esc(k)}</td>
      <td style="padding:7px 12px;border:1px solid ${LINE};font-size:14px;color:${INK};
                 font-family:-apple-system,'Segoe UI',Helvetica,Arial,sans-serif;">${esc(v)}</td>
    </tr>`).join('')}</table>`;

/** Plain-text part, so the mail is never sent as HTML only. */
export const textShell = (body) => `${String(body).trim()}

—
VentureOS AI · ${SITE}
Sceamdo Technologies Ltd, registered in England and Wales, company number
07955856, registered office Office 498, Unit 5, 399–405 Oxford Street,
Mayfair, London W1C 2BU. Data controller ICO registration ZC297465.`;
