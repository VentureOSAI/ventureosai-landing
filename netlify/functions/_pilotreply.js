/**
 * The commercial shape of a pilot request, and the draft reply.
 *
 * Deterministic on purpose. Every figure here is a commitment the founder
 * can be held to, so the arithmetic is code that can be asserted against
 * rather than prose a model produced. Nothing in this file calls out to a
 * model, and the draft is assembled from the record's own numbers.
 */

import crypto from 'node:crypto';
import { shell, esc, INK, SLATE } from './_email.js';

/* ── Where to pay ──────────────────────────────────────────────────────
   Pilots are settled by bank transfer. The details are read from the
   environment and are deliberately not in this file: the repository is
   public, so anything written here is published to the world and stays
   in the history, where it cannot be taken back.

   Set on the site as BANK_ACCOUNT_NAME, BANK_NAME, BANK_SORT_CODE,
   BANK_ACCOUNT_NO, BANK_SWIFT_BIC and BANK_IBAN. If any is missing the
   draft says the details follow separately rather than inventing one,
   and the review page shows which. */
export const BANK_FIELDS = ['BANK_ACCOUNT_NAME', 'BANK_NAME', 'BANK_SORT_CODE',
  'BANK_ACCOUNT_NO', 'BANK_SWIFT_BIC', 'BANK_IBAN'];
export const bankMissing = (env = process.env) =>
  BANK_FIELDS.filter((k) => !String(env[k] || '').trim());

export function bankBlock(reference, env = process.env) {
  if (bankMissing(env).length) return null;
  return [
    `Account name:   ${env.BANK_ACCOUNT_NAME}`,
    `Bank:           ${env.BANK_NAME}`,
    `Sort code:      ${env.BANK_SORT_CODE}`,
    `Account number: ${env.BANK_ACCOUNT_NO}`,
    `SWIFT/BIC:      ${env.BANK_SWIFT_BIC}`,
    `IBAN:           ${env.BANK_IBAN}`,
    `Reference:      ${reference}`
  ].join('\n');
}

/* A short stable reference so a transfer can be matched to the enquiry
   without reading the narrative. Derived from the address, so the same
   institution always quotes the same one, and short enough for the
   reference field on a bank transfer. */
/* ── Payment terms ─────────────────────────────────────────────────────
   Thirty days, not fourteen or twenty-eight. A UK contracting authority
   is already bound to pay an undisputed invoice within thirty days —
   regulation 113 of the Public Contracts Regulations 2015, carried
   forward by section 68 of the Procurement Act 2023 — so thirty is the
   figure their own finance team works to and is not negotiated.
   Fourteen would be breached routinely by an approval cycle, and a term
   that is always breached is worse than none.

   The second clause matters more than the first. The pilot is prepaid:
   Track A is live on day one. Without tying the start to cleared funds,
   a thirty-day term could oblige a branded portal to be stood up for an
   institution that has not paid. So the invoice is due in thirty days
   and the start is the later of the agreed date and the transfer
   arriving.

   Nothing is said about interest. The statutory right to it under the
   Late Payment of Commercial Debts (Interest) Act 1998 applies whether
   or not it is written here, and an interest clause in the email that
   wins the work reads as a threat.

   One number, changed in one place. */
export const PAYMENT_DAYS = 30;

export function paymentRef(email) {
  const h = crypto.createHash('sha256').update(String(email || '').trim().toLowerCase()).digest();
  const alpha = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = ''; for (let i = 0; i < 4; i++) out += alpha[h[i] % alpha.length];
  return `VOSP-${out}`;
}

/* ── The ladder ────────────────────────────────────────────────────────
   SOURCE OF TRUTH: ventureos-platform/netlify/functions/_plans.js.
   This is a mirror, because the platform is a separate repository and a
   build here cannot read it. Change the ladder there first, then here.
   The invariants below are tested, so a mirror that drifts into an
   impossible shape fails rather than quoting a wrong price. */
export const LADDER = [
  { key: 'community',   name: 'Community',                 price: 710000,  ventures: 20 },
  { key: 'incubator',   name: 'Incubator',                 price: 960000,  ventures: 27 },
  { key: 'accelerator', name: 'Accelerator',               price: 1600000, ventures: 46 },
  { key: 'campus',      name: 'Campus',                    price: 2240000, ventures: 64 },
  { key: 'ngo',         name: 'NGO Empower Pack',          price: 2560000, ventures: 74 },
  { key: 'portfolio',   name: 'Portfolio Intelligence',    price: 3040000, ventures: 88 },
  { key: 'corporate',   name: 'Corporate Venture Builder', price: 3830000, ventures: 110 },
  { key: 'origination', name: 'Customer Origination Pack', price: 4620000, ventures: 133 },
  { key: 'whitelabel',  name: 'White-label deployment',    price: 7110000, ventures: 206 }
];

export const CORE = { name: 'Core', price: 37000, ventures: 1 };
export const SETUP_FEE = 1500000;   // £15,000, the sovereign setup fee
export const FLOOR_PER_VENTURE = 34515; // £345.15, the published floor
export const PILOT_SHARE = 0.25;    // a quarter of the annual fee

/* Kept as a safety net only. No draft produces it any more — the setup
   fee is computed below — but pilot-review still refuses to send a body
   containing it, so a hand-edited draft can never go out with a hole. */
export const SETUP_MARK = '[SET THE SETUP FEE]';

/* ── The setup fee ─────────────────────────────────────────────────────
   One figure was ever approved: £15,000 for the sovereign package, which
   is 21.1% of its £71,100 and sits at the bottom of the 20-50% band
   enterprise software charges to implement.

   A flat £15,000 across the ladder would quote Community a setup fee of
   211% of its annual. A flat 21.1% would quote it £1,498, and the work
   does not shrink with the cohort: standing up a branded portal,
   configuring a jurisdiction, wiring the telephony and identity
   contracts and acceptance testing cost much the same for twenty
   founders as for two hundred.

   So the percentage slides across the approved band with package size —
   50% at the smallest, 21.1% at the sovereign tier. That is the same
   reasoning already accepted for Community's margin, which sits at 88.9%
   rather than 90% because its fixed overhead is a large share of a small
   package.

   The rule is not special-cased at the top: at 206 ventures it returns
   £15,002, which rounds to the £15,000 that was approved. */
const SETUP_PCT_SMALL = 0.50;
const SETUP_PCT_SOVEREIGN = 0.211;
const SETUP_ROUNDING = 5000;  // to the nearest £50

export function setupFor(annual, ventures) {
  const lo = LADDER[0].ventures;                    // 20
  const hi = LADDER[LADDER.length - 1].ventures;    // 206
  const f = Math.min(1, Math.max(0, (ventures - lo) / (hi - lo)));
  const pct = SETUP_PCT_SMALL - f * (SETUP_PCT_SMALL - SETUP_PCT_SOVEREIGN);
  const raw = pct * annual;
  const rounded = Math.round(raw / SETUP_ROUNDING) * SETUP_ROUNDING;
  /* Below the smallest institutional package the work is unchanged, so
     the fee does not fall below what that package pays for it. */
  const floor = Math.round(SETUP_PCT_SMALL * LADDER[0].price / SETUP_ROUNDING) * SETUP_ROUNDING;
  return Math.max(floor, rounded);
}

export const money = (pence) =>
  '£' + (pence / 100).toLocaleString('en-GB', { minimumFractionDigits: pence % 100 ? 2 : 0,
                                                maximumFractionDigits: 2 });

/* Rounds to whole pence, so a quarter of an odd annual fee never carries
   a fraction of a penny into a document someone signs. */
const quarter = (pence) => Math.round(pence * PILOT_SHARE);

/**
 * What the submitted numbers imply commercially.
 *
 * Above the top of the ladder we return a rate and no total. The field
 * asks how many founders go on the pilot, which is not the same question
 * as how many ventures run in a year, and a total derived from reading
 * one as the other is a number the founder would be held to. The rate is
 * his to commit; the volume is theirs to confirm.
 */
export function shape(foundersRaw) {
  const n = Number.parseInt(String(foundersRaw ?? '').replace(/[^0-9]/g, ''), 10);
  if (!Number.isFinite(n) || n <= 0) return { known: false };

  const top = LADDER[LADDER.length - 1];
  if (n > top.ventures) {
    return {
      known: true, withinLadder: false, founders: n,
      ratePerVenture: FLOOR_PER_VENTURE,
      setup: SETUP_FEE,
      /* For his eyes on the review page only — never placed in the draft. */
      indicativeAnnualIfVentures: n * FLOOR_PER_VENTURE,
      indicativePilotIfVentures: quarter(n * FLOOR_PER_VENTURE)
    };
  }

  /* A pilot is institutional by definition: Track A stands up a portal
     in the institution's own name for a cohort. There is no one-founder
     pilot, and pricing one against Core would quote a £3,550 setup fee
     on a £370 subscription. The smallest cohort a portal is stood up for
     is Community's twenty, so that is the floor here. Core is still the
     right answer for a solo founder — it is just not a pilot. */
  const pick = LADDER.find((p) => p.ventures >= n) || LADDER[LADDER.length - 1];
  const annual = pick.price;
  const pilot = quarter(annual);
  return {
    known: true, withinLadder: true, founders: n,
    package: pick.name, ventures: pick.ventures,
    annual, pilot, balance: annual - pilot,
    perVenture: Math.round(annual / pick.ventures),
    setup: setupFor(annual, pick.ventures),
    setupApproved: true
  };
}

const line = (s) => (s == null ? '' : String(s).trim());

/** The draft, in his voice, as plain text he can edit in the box. */
export function draft(record, sh) {
  const first = line(record.first_name) || 'there';
  const org   = line(record.organisation) || 'your organisation';
  const ctry  = line(record.country) || 'the country you named';
  const owner = line(record.outcome_owner);

  const head = `Dear ${first},

Thank you for asking about the ninety-day institutional pilot for ${org}.
This is the schedule priced to the numbers you gave.`;

  const ask = `What I need from you to put dates on this:

1. A start date.
2. ${ctry} confirmed as the pilot country.
3. A named owner for the Track B contracts${owner ? ` — you put this down as ${owner}` : ''}.
4. Billing details for the invoice: the legal entity and its address, a
   finance contact, and a purchase-order reference if your process needs one.`;

  /* The reply asked for three things and never said how to pay. An
     institution at this size pays against an invoice through
     procurement, not a card link — and there is no pilot price on the
     payment account to link to in any case; the ten live products are
     the annual packages.

     Bank details are named as belonging on the invoice and nowhere
     else. Invoice-redirection fraud works by putting account details
     into a plausible email thread, and a reply that quotes a figure and
     then asks for money is exactly the thread a forger wants to imitate.
     Saying so here costs a sentence and makes the forgery visible. */
  const ref = paymentRef(record.email);
  const bank = bankBlock(ref);
  const terms = `An invoice follows the billing details below, payable within
${PAYMENT_DAYS} days. Track A goes live on the start date you give me or on the
transfer reaching us, whichever is the later, so paying sooner starts you
sooner. This schedule holds for ${PAYMENT_DAYS} days from today.`;

  const payment = (amount) => bank
    ? `How it is paid: ${amount} is settled by bank transfer. ${terms}

${bank}

These details do not change. If you are ever sent different ones in our name,
telephone me before you pay anything.`
    : `How it is paid: ${amount} is settled by bank transfer. ${terms}
The account details are sent with the invoice.`;

  const close = `Mohammad Bukkar
Founder & Global CEO, Sceamdo Technologies Ltd`;

  const tracks = `Track A is live on day one: a portal carrying ${org}'s own name, mark and
colour, serving your cohort in ${ctry}. Nothing has to be approved, procured
or integrated first.

Track B runs in parallel, in your name, for the things that should be yours —
telephony shortcodes, your identity-verification provider and independent
security testing. You hold those contracts and pay at cost. Approvals still
outstanding on Track B never delay sign-off on Track A.`;

  if (!sh.known) {
    return `${head.replace('the numbers you gave', 'what you have told me so far')}

${tracks}

The pilot is a quarter of the annual fee, fixed for the ninety days, with no
per-use charges. Convert within thirty days of day ninety and the entire pilot
fee is credited against year one.

To price it I need one number: how many ventures you expect to run in the year.
Send me that and the full schedule follows by return.

${payment('The pilot fee')}

${ask}

${close}`;
  }

  if (!sh.withinLadder) {
    return `${head}

${tracks}

At ${sh.founders.toLocaleString('en-GB')} founders you are past the published packages, so this is a
sovereign deployment priced on your own volume rather than off the list.

The rate is ${money(sh.ratePerVenture)} a venture a year. That is the floor, and it does not
rise with volume. Setup is ${money(sh.setup)} once, covering the branded portal, your
jurisdiction, wiring your telephony and identity contracts, and acceptance
testing; it is quoted with your schedule and sits outside the credit.

The pilot is a quarter of the annual fee, fixed for the ninety days, with no
per-use charges. Convert within thirty days of day ninety and the entire pilot
fee is credited against year one — you pay the balance and nothing twice.

One question sets the total, and I would rather ask it than assume it: you gave
${sh.founders.toLocaleString('en-GB')} founders on the pilot. Is that also the number of ventures you expect
to run in the year? Those are different questions and they price differently.
Confirm the annual volume and your schedule follows the same day.

${payment('The pilot fee')}

${ask}

${close}`;
  }

  return `${head}

${tracks}

THE PACKAGE
${sh.package} — ${sh.ventures} ventures in the year, ${money(sh.annual)} a year.
That is ${money(sh.perVenture)} a venture, and it covers the ${sh.founders} founder${sh.founders === 1 ? '' : 's'} you named.

THE PILOT
${money(sh.pilot)} for the ninety days, fixed, with no per-use charges.

SETUP
${money(sh.setup)} once, covering the branded portal, your jurisdiction, wiring your
telephony and identity contracts, and acceptance testing. It is separate from
the credit below.

WHAT COMES BACK
Convert within thirty days of day ninety and the entire ${money(sh.pilot)} is credited
against year one. You pay the balance of ${money(sh.balance)} and nothing twice.

PAYMENT
${payment(money(sh.pilot))}

${ask}

${close}`;
}

/* The same draft as branded HTML. The body stays plain text in the review
   box so he can edit it without fighting markup; the shell is applied at
   send time, and the plain text travels as the alternative part. */
/* The draft is written with hard wraps so it reads well in the editing
   box, but an email reflows to the reader's width — kept as <br> the
   sentences break mid-line on every client. So single newlines become
   spaces, except where the break carries meaning: the numbered asks and
   the signature. */
const LINEBREAKS_MATTER = (p) =>
  /^\s*\d+\./m.test(p) || /Founder & Global CEO/.test(p)
  || /^(Account name|Bank|Sort code|IBAN):/m.test(p);
const flow = (p) => LINEBREAKS_MATTER(p)
  ? esc(p).replace(/\n/g, '<br>')
  : esc(p.replace(/\s*\n\s*/g, ' '));

export function draftHtml(bodyText) {
  const [head, ...rest] = String(bodyText).trim().split(/\n{2,}/);
  const blocks = rest.map((p) => {
    /* The all-caps labels are headings, not sentences. */
    const m = p.match(/^(THE PACKAGE|THE PILOT|SETUP|WHAT COMES BACK|PAYMENT)\n([\s\S]*)$/);
    if (m) return `<p style="margin:0 0 6px;font-family:ui-monospace,Menlo,monospace;font-size:11.5px;`
      + `letter-spacing:.09em;color:${SLATE};">${esc(m[1])}</p>`
      + `<p style="margin:0 0 16px;font-size:15px;line-height:1.65;color:${INK};">`
      + `${flow(m[2])}</p>`;
    return `<p style="margin:0 0 16px;font-size:15px;line-height:1.65;color:${INK};">`
      + `${flow(p)}</p>`;
  }).join('');
  return shell({ heading: '', bodyHtml:
    `<p style="margin:0 0 16px;font-size:15px;line-height:1.65;color:${INK};">`
    + `${flow(head)}</p>${blocks}`,
    preheader: 'Your ninety-day institutional pilot, priced to your numbers.' });
}

export function subjectFor(record, sh) {
  const ctry = line(record.country) || 'your pilot';
  return sh.known && sh.withinLadder
    ? `Your ninety-day pilot — ${ctry}, ${sh.package}`
    : `Your ninety-day pilot — ${ctry}`;
}
