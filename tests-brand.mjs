import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const http = require('node:http'); const fs = require('node:fs'); const path = require('node:path');
const ROOT='/home/claude/ventureosai-landing';
const T={'.html':'text/html','.css':'text/css','.svg':'image/svg+xml','.png':'image/png','.js':'text/javascript'};
const srv=http.createServer((q,r)=>{let p=q.url.split('?')[0];if(p.endsWith('/'))p+='index.html';
  const f=path.join(ROOT,p); if(!fs.existsSync(f)||fs.statSync(f).isDirectory()){r.writeHead(404);return r.end()}
  r.writeHead(200,{'content-type':T[path.extname(f)]||'text/plain'});fs.createReadStream(f).pipe(r)});
await new Promise(r=>srv.listen(8099,r));
const b=await chromium.launch(); let pass=0,fail=0;
const ok=(n,c,d='')=>c?(pass++,0):(fail++,console.log('  FAIL',n,'→',d));

for (const page of ['/index.html','/privacy/index.html','/terms/index.html','/cookies/index.html',
                    '/accessibility/index.html','/about/index.html','/tools/index.html',
                    '/confirmed/index.html','/404.html']) {
  const pg=await b.newPage({viewport:{width:1280,height:900}});
  await pg.goto('http://localhost:8099'+page,{waitUntil:'load'});
  const loaded = await pg.evaluate(()=>[...document.styleSheets].some(s=>(s.href||'').endsWith('/brand.css')));
  ok(page+' loads brand.css', loaded);
  const hdr = await pg.evaluate(()=>{const e=document.querySelector('.hdr');
    return e?getComputedStyle(e).borderImageSource:'none'});
  ok(page+' header carries the gradient', /linear-gradient/.test(hdr), hdr.slice(0,40));
  await pg.close();
}

const pg=await b.newPage({viewport:{width:1280,height:900}});
await pg.goto('http://localhost:8099/index.html',{waitUntil:'load'});
const r = await pg.evaluate(()=>{
  const g=s=>document.querySelector(s);
  const cs=s=>{const e=g(s);return e?getComputedStyle(e):null};
  return {
    recordSub: cs('.record-sub')?.borderImageSource || '',
    /* The per-venture table went when Core became one venture a year:
       it existed to show the fourth venture costing the same as the
       first, and there is no fourth. The note that replaced it carries
       the price. */
    pervNote:  g('.perv-note') ? g('.perv-note').textContent.trim() : '',
    tier:      cs('.price .tier')?.color || '',
    chain:     cs('.chain i')?.color || '',
    limits:    cs('.limits')?.borderLeftColor || '',
    band:      cs('#arithmetic')?.backgroundImage || '',
    best:      cs('.price--best')?.borderTopColor || '',
  };
});
ok('the running-across divider is a gradient, not a black bar', /linear-gradient/.test(r.recordSub), r.recordSub.slice(0,40));
ok('the price note states the yearly figure', /£370 a year/.test(r.pervNote), r.pervNote.slice(0,60));
ok('and the monthly equivalent of it', /£30\.83 a month/.test(r.pervNote), r.pervNote.slice(0,80));
ok('no four-venture arithmetic survives anywhere', !/247\.50|four ventures/i.test(r.pervNote));
ok('tier labels are cyan', r.tier==='rgb(14, 116, 144)', r.tier);
ok('chain arrows carry the brand', r.chain==='rgb(6, 182, 212)', r.chain);
ok('the caution block is amber', r.limits==='rgb(180, 83, 9)', r.limits);
ok('the commercial band is tinted', /linear-gradient/.test(r.band), r.band.slice(0,40));
ok('the recommended tier is emerald-bordered', r.best==='rgb(4, 120, 87)', r.best);

// Every button on every page, as rendered.
//
// The pilot page's submit button shipped with dark green text on the dark
// green button and the label could not be read. The CSS was right in
// isolation: `.doc a{color:var(--emerald)}` simply outranks `.btn-go` on
// specificity. No string check on the stylesheet would have caught it,
// because nothing in the stylesheet was wrong — only the cascade was. So
// this measures what the browser actually paints.
{
  const lum = (h) => {
    const v = [1,3,5].map(i => { const c = parseInt(h.slice(i,i+2),16)/255;
      return c <= 0.03928 ? c/12.92 : Math.pow((c+0.055)/1.055, 2.4); });
    return 0.2126*v[0] + 0.7152*v[1] + 0.0722*v[2];
  };
  const hex = (rgb) => '#' + (rgb.match(/\d+/g)||['0','0','0']).slice(0,3)
    .map(n => (+n).toString(16).padStart(2,'0')).join('');
  for (const page of ['/index.html','/pilot/index.html','/compare/index.html',
                      '/ambassadors/index.html','/about/index.html','/tools/index.html']) {
    await pg.goto('http://localhost:8099'+page, {waitUntil:'load'});
    const buttons = await pg.evaluate(() =>
      [...document.querySelectorAll('a.btn, button.btn')]
        .filter(n => n.offsetParent !== null)
        .map(n => { const s = getComputedStyle(n);
          return { text: (n.textContent||'').trim().slice(0,40),
                   fg: s.color, bg: s.backgroundColor }; }));
    for (const btn of buttons) {
      if (/rgba\(0, 0, 0, 0\)/.test(btn.bg)) continue;   // transparent: sits on the page colour
      const L1 = lum(hex(btn.fg)), L2 = lum(hex(btn.bg));
      const ratio = (Math.max(L1,L2)+0.05) / (Math.min(L1,L2)+0.05);
      ok(`${page} \u2014 "${btn.text}" is readable`, ratio >= 4.5,
         `${hex(btn.fg)} on ${hex(btn.bg)} is ${ratio.toFixed(2)}:1`);
    }
  }
}

// A legal table
await pg.goto('http://localhost:8099/privacy/index.html',{waitUntil:'load'});
const t = await pg.evaluate(()=>{
  const th=document.querySelector('.doctable th'); const td2=document.querySelector('.doctable tbody tr:nth-child(2) td');
  return {th: th?getComputedStyle(th).color:'', thBg: th?getComputedStyle(th).backgroundColor:'',
          zebra: td2?getComputedStyle(td2).backgroundColor:''};
});
ok('legal table headings are cyan', t.th==='rgb(14, 116, 144)', t.th);
ok('legal table headings are tinted', t.thBg!=='rgba(0, 0, 0, 0)', t.thBg);
ok('legal tables have zebra rows', t.zebra!=='rgb(255, 255, 255)', t.zebra);

await pg.close();

/* ── the five scoped cards must land the visitor on the form, named ──
   An enquiry that arrives without saying which package was pressed is a lead
   the founder has to chase for the basics. The scroll is animated, so wait for
   the form to come to rest before measuring, not a fixed delay. */
for (const pkg of ['NGO Empower Pack','Corporate Venture Builder','Portfolio Intelligence',
                   'Customer Origination Pack','White-label deployment']) {
  const p2 = await b.newPage({viewport:{width:1280,height:900}});
  await p2.goto('http://localhost:8099/index.html',{waitUntil:'load'});
  await p2.click(`a[data-package="${JSON.stringify(pkg).slice(1,-1)}"]`);
  /* Wait for the thing being asserted: the form actually in view. A
     "has it stopped moving" check can fire before the scroll even starts. */
  await p2.waitForFunction(
    () => Math.abs(document.getElementById('join').getBoundingClientRect().top) < window.innerHeight,
    { timeout: 5000 }).catch(() => {});
  const r = await p2.evaluate(() => ({
    field: document.getElementById('pkgfield').value,
    note: document.getElementById('pkgnote').hidden ? null : document.getElementById('pkgnote').textContent,
    atForm: Math.abs(document.getElementById('join').getBoundingClientRect().top) < window.innerHeight
  }));
  ok(`${pkg}: enquiry form is reached and names the package`,
     r.field === pkg && r.note === 'Enquiry about: ' + pkg && r.atForm, JSON.stringify(r));
  await p2.close();
}

await b.close(); srv.close();

/* ── the ladder matches the catalogue ──────────────────────────────────
   The site went live for a few minutes carrying the 80% figures while
   the platform's catalogue held the 90% ones, because the prices were
   copied from a message instead of from the catalogue. Checked by tier
   name rather than by position, so reordering the cards cannot hide a
   mismatch. */
{
  const fs = await import('node:fs');
  const html = fs.readFileSync(new URL('./index.html', import.meta.url), 'utf8');
  const LADDER = {
    'Free tools': '£0',
    'Core': '£370',
    'Community Venture Hub': '£7,100',
    'Incubator Coaching Pack': '£9,600',
    'Accelerator Suite': '£16,000',
    'Campus Startup Portal': '£22,400',
    /* The five scoped packages publish no price. They are contracted one
       at a time, so a figure on the page would be an offer nobody meant to
       make. Removed from the live site 29 December 2026. */
    'NGO Empower Pack': 'Priced on scope',
    'Corporate Venture Builder': 'Priced on scope',
    'Portfolio Intelligence': 'Priced on scope',
    'Customer Origination Pack': 'Priced on scope',
    'White-label deployment': 'Priced on scope'
  };
  const SCOPED = ['NGO Empower Pack', 'Corporate Venture Builder',
    'Portfolio Intelligence', 'Customer Origination Pack', 'White-label deployment'];
  /* Split into cards first. A single sweeping regex kept pairing one
     card's tier with another card's amount once the markup between them
     varied. */
  const found = {};
  for (const card of html.split('<div class="price').slice(1)) {
    const tier = /<div class="tier">([^<]*)</.exec(card);
    const amt  = /<div class="amt[^"]*">([^<]*)</.exec(card);
    if (tier && amt) found[tier[1].trim()] = amt[1].trim().replace(/&pound;/g, '£');
  }

  for (const [tier, want] of Object.entries(LADDER))
    ok(`${tier} is ${want}`, found[tier] === want, `found ${found[tier]}`);
  ok('every card on the page is one we priced',
     Object.keys(found).length === Object.keys(LADDER).length,
     Object.keys(found).join(', '));

  /* Not just "says the words" — no figure of any kind may survive in a
     scoped card, including the allowance line that sat under the price. */
  for (const card of html.split('<div class="price').slice(1)) {
    const tier = (/<div class="tier">([^<]*)</.exec(card) || [, ''])[1].trim();
    if (!SCOPED.includes(tier)) continue;
    const upto = card.split('<ul class="incl"')[0];
    ok(`${tier} shows no price`, !/&pound;|£/.test(upto));
    ok(`${tier} shows no yearly allowance`, !/class="allow"/.test(upto));
    ok(`${tier} shows no bare figure`, !/\b\d[\d,]{2,}\b/.test(upto));
  }
}


/* ── the five self-serve packages can actually be bought, and only those five ──
   The cards carried disabled buttons and enquiry links for weeks, so a price
   with no way to pay it is a price list, not a shop. From 16 Dec the five
   institutional packages are deliberately the other way round: scoped and
   contracted, never charged from the page. */
{
  const fs = await import('node:fs');
  const html = fs.readFileSync(new URL('./index.html', import.meta.url), 'utf8');

  /* Bought directly from the page, each on its own checkout link. */
  const SELF_SERVE = {
    'Core': '28E00i4IX20j78efqn8IU0e',
    'Community Venture Hub': '9B64gycbpfR93W2fqn8IU05',
    'Incubator Coaching Pack': '8x214m1wL20j2RY7XV8IU06',
    'Accelerator Suite': '6oUdR83ETgVd0JQ0vt8IU07',
    'Campus Startup Portal': '7sYcN4a3h9sL8ci0vt8IU08'
  };
  /* Scoped and contracted. These links still exist in Stripe; they must not be
     reachable from the site, or a ministry pays £71,100 by card with no
     agreement signed — the exact thing the release controls forbid. */
  const SCOPED = {
    'NGO Empower Pack': 'cNi5kC1wLawPeAG6TR8IU09',
    'Corporate Venture Builder': '3cI7sKb7leN5506gur8IU0b',
    'Portfolio Intelligence': '00w28qdft0Wf0JQ3HF8IU0a',
    'Customer Origination Pack': '14AeVc3ETbAT0JQ7XV8IU0c',
    'White-label deployment': '3cIaEW6R5cEXeAG2DB8IU0d'
  };

  const cards = {};
  for (const card of html.split('<div class="price').slice(1)) {
    const tier = /<div class="tier">([^<]*)</.exec(card);
    if (tier) cards[tier[1].trim()] = card;
  }

  for (const [tier, id] of Object.entries(SELF_SERVE)) {
    const card = cards[tier] || '';
    ok(`${tier} has its own checkout`, card.includes(`buy.stripe.com/${id}`),
       (/href="([^"]*)"/.exec(card) || [])[1] || 'no link');
  }
  for (const [tier, id] of Object.entries(SCOPED)) {
    ok(`${tier}: its checkout link appears nowhere on the site`, !html.includes(id));
  }

  /* A card linking to the wrong package's checkout takes the wrong money,
     which is worse than no link at all. Core's link is used twice on purpose:
     the hero button and the Core card both sell it. */
  const ids = [...html.matchAll(/buy\.stripe\.com\/(\w+)/g)].map(m => m[1]);
  const counts = ids.reduce((m, i) => (m[i] = (m[i] || 0) + 1, m), {});
  ok('no checkout link is reused except Core\u2019s, on the hero and its card',
     Object.entries(counts).every(([id, n]) => n === 1 || (id === SELF_SERVE.Core && n === 2)),
     JSON.stringify(counts));
  ok('every self-serve package is covered by a link on the page',
     Object.values(SELF_SERVE).every(id => ids.includes(id)));
  ok('nothing on the page is still disabled', !/\sdisabled(\s|>)/.test(html));
}

/* ── Terms of Use v2.0: the commercial facts the publication pack flags ──
   Every one of these was wrong on 16 Dec 2026: the Terms still sold a
   £99/month, £990/year subscription with a four-venture fair-use allowance,
   and said nothing at all about cancellation, refunds or what happens to a
   founder's ventures when they stop paying. */
{
  const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
  const t = read('terms/index.html');

  ok('terms: no £99 monthly or £990 annual anywhere',
    !/\u00a399 per month|\u00a3990 per year/.test(t));
  ok('terms: no four-venture fair use',
    !/[Ff]air use is four ventures/.test(t));
  ok('terms: states there is no monthly subscription',
    /no monthly subscription/i.test(t));

  /* Withdrawn 17 Dec 2026: the price list belongs on the pricing page and not
     in the contract, the delivery budget is not a published commitment, and
     the revision history is kept off this page to keep it summarised. */
  ok('terms: carries no price table',
    !/doctable/.test(t) && !/The packages, their annual price/.test(t));
  ok('terms: quotes no package price',
    !['340','7,100','9,600','16,000','22,400','25,600','30,400','38,300','46,200','71,100']
      .some(n => t.includes('&pound;' + n)));
  ok('terms: makes no delivery-budget promise',
    !/delivery budget/i.test(t) && !/We publish the figure for your package/.test(t));
  ok('terms: has no version-history section',
    !/Version and revision history/.test(t) && !/id="s17"/.test(t));
  ok('terms: nothing still points at the removed table or section',
    !/figures above/.test(t) && !/prices in section 2/.test(t) && !/#s17/.test(t));
  ok('terms: still carries a version number and an effective date',
    /VERSION \d+\.\d+/.test(t) && /EFFECTIVE \d+ \w+ \d{4}/.test(t));
  ok('terms: the five scoped packages are still named as contracted individually',
    /are not sold through the website/.test(t) &&
    /their published figures are starting prices/.test(t));

  ok('terms: tax treatment matches the Stripe prices (inclusive)',
    /inclusive of VAT or equivalent sales tax/.test(t) && /Nothing is added at checkout/.test(t));
  ok('terms: renewal, cancellation and the 14-day right are all stated',
    /renew annually/.test(t) && /You may cancel at any time/.test(t) && /14 days from purchase/.test(t));
  ok('terms: price or allowance changes apply only from renewal',
    /applies only from your next renewal, never during a subscription year/.test(t));
  ok('terms: founder owns the generated artefacts',
    /We claim no ownership of them and no share in the business/.test(t));
  ok('terms: export is free, unlimited and in portable formats',
    /no charge for exporting and no limit/.test(t) && /open in common software without this Platform/.test(t));
  ok('terms: website hosting is transferable to the founder',
    /transfer the hosting project into your own account/.test(t));
  ok('terms: 90-day retention after a subscription ends, with export still available',
    /90 days/.test(t) && /Export remains available to you throughout those 90 days/.test(t));
  ok('terms: no lien or right of retention over the founder\u2019s assets',
    /Nothing in these Terms gives us a lien, a security interest or a right of retention/.test(t));
  ok('terms: contents list and headings agree',
    (t.match(/<h2 id="s(\d+)"/g) || []).length === (t.match(/<li><a href="#s(\d+)"/g) || []).length);

  /* Section numbering must be unbroken 1..n after the insert shifted everything. */
  const ids = [...t.matchAll(/<h2 id="s(\d+)">(\d+)\./g)].map(m => [Number(m[1]), Number(m[2])]);
  ok('terms: section ids and their printed numbers match, 1..n with no gaps',
    ids.length > 0 && ids.every(([id, num], i) => id === num && id === i + 1));
}

/* ── No stale price anywhere a visitor or buyer can see it ──
   The publication pack's third P0: check every page, not just pricing. */
{
  const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
  const stale = /\u00a399\s*(\/|a |per )\s*month|\u00a3990/i;
  for (const page of ['index.html','about/index.html','tools/index.html',
                      'confirmed/index.html','privacy/index.html','cookies/index.html',
                      'accessibility/index.html']) {
    const body = read(page);
    ok(`${page}: carries no withdrawn price`, !stale.test(body));
  }
  ok('index: the monthly figure is labelled as a yearly bill, not monthly billing',
    /billed once\s+a year rather than monthly/.test(read('index.html')));
  ok('index: VAT wording matches the inclusive Stripe prices',
    /include VAT where it applies/.test(read('index.html')) &&
    !/exclude VAT/.test(read('index.html')));
}

/* ── Only Core through Campus may be bought from the page ──
   The publication pack's fourth P0: qualify scope and sign agreed service terms
   before collecting payment from white-label and regulated institutions. The
   white-label card used to say "Scope a deployment" over a live £71,100 charge. */
{
  const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
  const home = read('index.html'), t = read('terms/index.html');

  const buyable = ['Core','Community Venture Hub','Incubator Coaching Pack',
                   'Accelerator Suite','Campus Startup Portal'];
  const scoped  = ['NGO Empower Pack','Corporate Venture Builder','Portfolio Intelligence',
                   'Customer Origination Pack','White-label deployment'];

  /* Each scoped package's card must point at the enquiry form, not at a checkout. */
  for (const pkg of scoped) {
    const card = home.slice(home.indexOf('>' + pkg + '<'));
    const cta  = card.slice(0, card.indexOf('</a>') + 4).match(/<a class="btn btn-go"[^>]*>/);
    ok(`${pkg}: card opens the enquiry form`, !!cta && /href="#join"/.test(cta[0]), cta && cta[0]);
    ok(`${pkg}: card carries no checkout link`, !!cta && !/buy\.stripe\.com/.test(cta[0]));
    ok(`${pkg}: enquiry is labelled with the package`,
      !!cta && cta[0].includes(`data-package="${pkg}"`));
  }
  /* The five that stay buyable must still each have their own live checkout. */
  for (const pkg of buyable) {
    const card = home.slice(home.indexOf('>' + pkg + '<'));
    const cta  = card.slice(0, card.indexOf('</a>') + 4).match(/<a class="btn btn-go"[^>]*>/);
    ok(`${pkg}: still bought directly`, !!cta && /buy\.stripe\.com/.test(cta[0]), cta && cta[0]);
  }
  ok('form carries a package field the backend can capture',
    /<input type="hidden" name="package" id="pkgfield"/.test(home));
  ok('terms say the five scoped packages are not sold through the website',
    /are not sold through the website/.test(t) &&
    scoped.slice(0,4).every(p => t.includes(p)));
  ok('terms carry a version number', /VERSION \d+\.\d+/.test(t));
}

/* ── 02 Validate names everything it returns ──
   The stage produced all seven pieces from the start, but the public page
   described three of them, so the deliverables a founder is actually
   buying were invisible on the page that sells them. */
{
  const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
  const home = read('index.html');
  const step = home.slice(home.indexOf("['02','Validate'"), home.indexOf("['03','Plan'"));

  for (const piece of [
    'business idea validation report', 'valuation by five expert methods',
    'consolidated validation and valuation summary', 'investor readiness scorecard',
    'funding strategy map', 'startup maturity heatmap', 'pitch readiness checklist'
  ]) ok(`02 Validate names the ${piece}`, step.toLowerCase().includes(piece), step.slice(0, 80));

  for (const method of ['Scorecard','Venture Capital','Risk Factor Summation','Berkus','Comparable'])
    ok(`02 Validate names the ${method} method`, step.includes(method));

  ok('02 Validate keeps the limitation statement',
    /limits of the valuation are written inside the document/.test(step));
  ok('02 Validate keeps regulatory findings advisory',
    /the decision stays yours/.test(step));
  ok('the Smart Validation card lists more than a score',
    /investor readiness, funding strategy, maturity and pitch readiness/
      .test(home.slice(home.indexOf("'Smart Validation'"), home.indexOf("'Plan &amp; Financials'"))));
}

/* The model is a financial model, and saying so costs one word. Kept
   consistent across all three places the page mentions it. */
{
  const home = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  ok('every mention of the three-statement model calls it a financial model',
    !/three-statement model/.test(home) &&
    (home.match(/three-statement financial model/g) || []).length === 3,
    String((home.match(/three-statement[^,.]*/g) || []).join(' | ')));
}

/* ── what runs after the ten steps are done ──
   The always-on list held three platform features and no ongoing output,
   while the thing the platform actually does every month — work out what
   is due, what threshold has been crossed and how the plan is tracking,
   and email it — appeared nowhere on the site at all. */
{
  const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
  const home = read('index.html');
  const always = home.slice(home.indexOf('const ALWAYS = ['), home.indexOf("document.getElementById('outs')"));

  ok('the monthly operating run is published', /A monthly operating run/.test(always));
  ok('it says when it runs and that it arrives by email',
    /first of every month/.test(always) && /by email/.test(always), always.slice(0, 200));
  ok('it names the ninety-day horizon the engine actually uses',
    /ninety days/.test(always));
  ok('the annual statutory cycle is published',
    /annual statutory cycle/i.test(always));
  ok('and says the accounts are prepared, never filed for you',
    /never filed on your behalf/.test(always));
  ok('hosting continuity is published', /A website that stays up/.test(always));

  /* Nothing may claim the site is watched. Publishing checks the address
     answers once; after that nothing looks at it again. */
  ok('nothing claims the website is monitored',
    !/monitor|uptime|always online|24\/7/i.test(always), always);

  /* The review is monthly. "Continuously" was on the page and overstated
     it, which is the kind of claim the release controls exist to stop. */
  ok('step 10 no longer claims continuous review',
    !/reviewed continuously/.test(home));
  ok('step 10 says monthly instead',
    /reviewed every month against the plan/.test(home));

  /* Step 09 has to match the engine, which now prepares the accounts. */
  const step9 = home.slice(home.indexOf("['09','Operate'"), home.indexOf("['10','Grow'"));
  ok('step 09 says the year-end accounts are prepared',
    /year-end accounts prepared from your own financial model/.test(step9), step9.slice(0, 120));
  ok('step 09 names what the accounts contain',
    /balance sheet, profit and loss, notes/.test(step9));
  ok('step 09 keeps the prepared-not-filed boundary',
    /Everything is prepared and nothing is filed/.test(step9));
  ok('step 09 is not UK-specific',
    /your jurisdiction requires/.test(step9) && !/Companies House|HMRC/.test(step9), step9);

  ok('the plan card no longer counts three always-on capabilities',
    !/the three always-on capabilities/.test(home));
}

/* ── the ambassador's code has to survive to the till ──
   We promise "a code that tracks every founder who starts through you".
   ?ref= reached the enquiry form and stopped there: a founder who
   followed the link and then pressed Start went to checkout with nothing
   attached, losing the one event worth attributing. */
{
  const home = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  ok('the code is carried to Stripe as client_reference_id',
    /searchParams\.set\('client_reference_id', refParam\)/.test(home));
  ok('it is applied to every checkout link on the page, not just the first',
    /querySelectorAll\('a\[href\*="buy\.stripe\.com"\]'\)/.test(home));
  ok('it is kept for the visit so reading the page first does not lose it',
    /sessionStorage\.setItem\(REF_KEY/.test(home));
  ok('a code is stripped to what Stripe accepts',
    /replace\(\/\[\^A-Za-z0-9_-\]\/g, ''\)/.test(home));
  ok('a bad link never stops the sale',
    /leave the link alone rather than break the sale/.test(home));

  /* The terms a buyer is bound by must be ours and readable before they
     reach a checkout we do not control the wording of. */
  ok('the Terms of Use are linked beside the prices',
    /Buying is subject to our[\s\S]{0,120}terms\/index\.html/.test(home));
  ok('the Privacy Policy is linked beside the prices',
    /privacy\/index\.html">Privacy Policy<\/a>/.test(home));
  ok('renewal and cancellation are stated before checkout',
    /renew each year at the price then published until cancelled/.test(home));
  ok('and no supplier is named while saying whose terms apply',
    !/Stripe/i.test(home.slice(home.indexOf('Buying is subject to our') - 400,
                               home.indexOf('Buying is subject to our') + 400)));
}

/* ── the Terms and the Privacy Policy must say the same thing ──
   Both are linked side by side from the checkout footer. The Terms
   promised 90 days of post-cancellation access so a founder can export;
   the Privacy Policy said the venture was kept only while the
   subscription was active. A founder who cancelled and relied on the
   Terms would have found the other document saying it was already gone. */
{
  const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
  const terms = read('terms/index.html'), privacy = read('privacy/index.html');

  ok('the Terms promise 90 days after a subscription ends',
    /We keep your venture data for 90 days after the end of the subscription/.test(terms));
  ok('and the Privacy Policy retention row says 90 days too',
    /for 90 days after it ends so you can export it or resubscribe/.test(privacy));
  ok('the Privacy Policy no longer says the venture is kept only while active',
    !/While your subscription is active\. Deleted within 30 days/.test(privacy));
  ok('the right to ask for deletion at any time is kept',
    /within 30 days of your asking us to delete it at any time/.test(privacy));
  ok('the Privacy Policy carries a version and an effective date',
    /VERSION \d+\.\d+/.test(privacy) && /EFFECTIVE \d+ \w+ \d{4}/.test(privacy));
  ok('the Privacy Policy still names no supplier',
    !/(Netlify|Stripe|Resend|Anthropic|SiteGround)/i.test(privacy));
}

/* ── the directory lists only tools that work ──
   The page advertised 34 free tools. Fifteen called the model API from
   the browser with no key and had never worked since they were deployed
   in June; six more asked the visitor to paste their own API key; five
   had no repository left to check. Nine run. A directory that sends a
   founder to a failure is worse than a shorter directory. */
{
  const tools = fs.readFileSync(path.join(ROOT, 'tools/index.html'), 'utf8');
  const home  = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');

  const arr = /const TOOLS = (\[[\s\S]*?\]);/.exec(tools);
  ok('the tools array still parses', !!arr);
  const list = JSON.parse(arr[1]);

  const WORKING = ['/', '/pivot', '/pricing', '/hire', '/cohort-readiness',
                   '/compliance-pack', '/proposal-builder', '/pitch', '/time-audit'];
  ok('the directory lists exactly the nine that work',
     list.length === 9 && WORKING.every(p => list.some(t => t.p === p)),
     list.map(t => t.p).join(' '));

  /* The ones that fail must not be reachable from the page at all. */
  for (const gone of ['/idea-validator', '/readiness-check', '/execution-debt',
                      '/first-year', '/pre-bankability', '/sme-launch-pack',
                      '/register-pack', '/funding-route', '/business-plan'])
    ok(`${gone} is no longer listed`, !list.some(t => t.p === gone));

  ok('no page still advertises thirty-four tools',
     !/thirty-four/i.test(tools + home) && !/34 tools/i.test(tools + home));
  ok('the tools page headline matches the count', /Nine tools, all free/.test(tools));
  ok('the live badge matches', /9 TOOLS LIVE/.test(tools));
  ok('the pricing card matches', /9 tools, nothing expires/.test(home));
  ok('the hero link matches', /Nine standalone tools are free/.test(home));
  ok('the page says the rest are being rebuilt rather than pretending',
     /More are being rebuilt and will appear here as each is tested/.test(tools));
  ok('an audience with no tools left is offered no filter',
     /if \(!n\) return '';/.test(tools));
}

/* The header "Start a venture" opens the app, not a checkout, so a
   founder arriving on an ambassador's link and taking that route reached
   the till with no code and the ambassador went uncredited. */
{
  const home = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  ok('links into the app carry the code too',
    /querySelectorAll\('a\[href\*="app\.ventureosai\.com"\]'\)/.test(home) &&
    /searchParams\.set\('ref', refParam\)/.test(home));
  ok('and a bad link never breaks the journey',
    /leave the link alone rather than break the journey/.test(home));
}


/* ───────────────────────────────────────────────────────────────────
   AMBASSADOR TERMS AND THE AMBASSADOR WELCOME

   These assert what a reader actually receives, not that the source
   mentions a flag. The scoped-package bug this morning passed a test
   that only checked the source named `scoped`, while every renderer
   still showed "Start yearly". So the confirmation page is executed
   here, and the email builders are called, rather than grepped.
   ─────────────────────────────────────────────────────────────────── */
{
  const readf = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
  const amb = readf('ambassadors/index.html');
  const home = readf('index.html');
  const confirmJs = readf('netlify/functions/confirm.js');
  const subJs = readf('netlify/functions/submission-created.js');

  // ── the page exists and is versioned ──
  ok('ambassador terms page exists', amb.length > 2000);
  ok('ambassador terms carry a version', /VERSION 1\.0/.test(amb));
  ok('ambassador terms carry an effective date', /EFFECTIVE 20 DECEMBER 2026/.test(amb));
  ok('ambassador terms title is its own', /<title>Ambassador Terms \| VentureOS AI<\/title>/.test(amb));
  ok('ambassador terms canonical points at itself',
    /canonical[^>]+ventureosai\.com\/ambassadors\//.test(amb));

  // ── every commitment confirmed is actually on the page ──
  const COMMITMENTS = [
    ['credit attaches at payment',      /attached at the moment of payment/i],
    ['last code before payment wins',   /carried most recently is the one recorded/i],
    ['credit lasts while they subscribe', /for as long as that founder keeps subscribing/i],
    ['code does not expire',            /does not expire while you are an ambassador/i],
    ['public naming needs both consents', /only with your permission and the founder/i],
    ['counts, not identities',          /will not tell you who they are/i],
    ['disclosure when posting',         /say that you are an ambassador/i],
    ['not an agent or employee',        /not our employee, our agent/i],
    ['cannot offer discounts or prices', /cannot offer a discount, agree a price/i],
    ['may leave at any time',           /stop being an ambassador at any time/i],
    ['existing credit survives leaving', /already credited to you stays credited to you/i],
    ['code withdrawn for misrepresentation', /withdraw a code if it is used to misrepresent/i],
    ['nobody is paid for recruiting',   /not paid, by us or by anyone/i],
    ['no commission or referral fee',   /no commission, no revenue share and no referral fee/i],
    ['changes are not retrospective',   /never retrospectively/i]
  ];
  for (const [name, re] of COMMITMENTS) ok(`ambassador terms: ${name}`, re.test(amb));

  // ── it does not promise the credit list he declined to commit to ──
  ok('ambassador terms do not claim a public list already exists',
    !/(public list|list of ventures and (the )?leaders|leaderboard)/i.test(amb),
    'he is not content to commit to a public credit list before the first venture exists');
  ok('ambassador terms say naming is conditional, not scheduled',
    /We will name you publicly/.test(amb) && !/we publish a list/i.test(amb));

  // ── no vendor is named, per the standing instruction ──
  for (const v of ['Netlify', 'Resend', 'Stripe', 'SiteGround']) {
    ok(`ambassador terms name no supplier: ${v}`, !new RegExp(v, 'i').test(amb));
  }

  // ── reachable from the site ──
  ok('footer links the ambassador terms',
    /<li><a href="ambassadors\/index\.html">Ambassador Terms<\/a><\/li>/.test(home));
  ok('the ambassador section links its terms',
    /Nobody is paid for recruiting[\s\S]{0,200}ambassadors\/index\.html/.test(home));

  // ── the code generator ──
  const CODE_RE = /const CODE_ALPHABET = '([A-Z0-9]+)';/;
  const alpha = (confirmJs.match(CODE_RE) || [])[1] || '';
  ok('code alphabet is defined', alpha.length === 32, alpha.length + ' chars');
  for (const ch of ['O', '0', 'I', '1']) {
    ok(`code alphabet excludes the misheard character ${ch}`, !alpha.includes(ch));
  }
  const crypto = await import('node:crypto');
  const codeFor = (email, secret = 'vosai') => {
    const h = crypto.createHmac('sha256', secret).update(String(email).trim().toLowerCase()).digest();
    let out = ''; for (let i = 0; i < 4; i++) out += alpha[h[i] % alpha.length];
    return `VOSAI-${out}`;
  };
  ok('a code is stable for one address', codeFor('ama@hub.gh') === codeFor('AMA@HUB.GH  '));
  ok('a code differs between addresses', codeFor('ama@hub.gh') !== codeFor('kofi@accra.io'));
  ok('a code is shaped VOSAI-XXXX', /^VOSAI-[A-Z0-9]{4}$/.test(codeFor('x@y.z')));
  ok('confirm.js derives the code from the email, not at random',
    /codeFor\(confirmed\.email\)/.test(confirmJs) && !/randomBytes|Math\.random/.test(confirmJs),
    'one person must not be able to mint several codes by resubmitting');

  // ── the ambassador is actually emailed, which is what was missing ──
  ok('confirm.js emails the ambassador themselves',
    /to: \[confirmed\.email\]/.test(confirmJs),
    'before this, the only email on confirmation went to the admin');
  ok('the ambassador email carries the code in its subject',
    /subject: `Your ambassador code: \$\{confirmed\.ambassador_code\}`/.test(confirmJs));
  ok('the ambassador email carries a ready-to-paste link',
    /\$\{SITE_URL\}\/\?ref=\$\{encodeURIComponent\(confirmed\.ambassador_code\)\}/.test(confirmJs));
  ok('the ambassador email links the terms',
    /\/ambassadors\//.test(confirmJs));
  ok('the ambassador email offers a walkthrough',
    /walkthrough/i.test(confirmJs));
  ok('a failed send cannot lose the signup',
    /try \{[\s\S]{0,1400}catch \(e\) \{[\s\S]{0,300}Ambassador email threw/.test(confirmJs));
  ok('the code is stored against the record',
    /confirmed\.ambassador_code = codeFor/.test(confirmJs));
}


/* ── Executed, not grepped ──────────────────────────────────────────
   The confirmation page and both email builders are run here with each
   role, and the output inspected. A test that only checked the source
   named a flag is exactly what let the scoped packages keep selling. */
{
  const readf = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');

  // ── run the confirmed page's script under each role ──
  const page = readf('confirmed/index.html');
  const script = page.split('<script>').pop().split('</script>')[0];
  const render = (search) => {
    const ids = {};
    const el = (id) => (ids[id] = ids[id] || { textContent: '', innerHTML: '', style: {} });
    const sandbox = {
      location: { search },
      document: { getElementById: el },
      URLSearchParams,
      Date
    };
    new Function('location', 'document', 'URLSearchParams', 'Date', script)(
      sandbox.location, sandbox.document, URLSearchParams, Date
    );
    return ids;
  };

  const inst = render('?s=ok');
  const ambv = render('?s=ok&r=amb');

  ok('confirmed page, institutional: promises a named human, not a deadline',
    /named person/.test(inst.body.textContent) &&
    !/five working days|architecture brief/.test(inst.body.textContent + inst.next.innerHTML),
    'he asked for the five-day deadline and the architecture brief gone from everywhere');
  ok('confirmed page, ambassador: the code is already issued',
    /code has been issued/.test(ambv.body.textContent));
  ok('confirmed page, ambassador: no five-day wait anywhere',
    !/five working days/.test(ambv.body.textContent) &&
    !/five working days/.test(ambv.next.innerHTML) &&
    !/architecture brief/.test(ambv.next.innerHTML),
    'an ambassador was being told to wait five days for an architecture brief');
  ok('confirmed page, ambassador: says there is no approval step',
    /no approval step/i.test(ambv.next.innerHTML));
  ok('confirmed page, ambassador: offers the terms',
    /ambassadors\/index\.html/.test(ambv.actions.innerHTML));
  ok('confirmed page: the two roles render different titles',
    inst.title.textContent !== ambv.title.textContent);
  ok('confirmed page: an unknown status still renders an error view',
    /could not confirm/i.test(render('?s=nonsense').title.textContent));

  // ── run both opt-in email builders under each role ──
  /* Imported, not eval'd from source. The old version stripped the
     imports and ran the text through new Function, which worked only
     while the builders depended on nothing — the moment they used the
     shared email shell it threw ReferenceError instead of testing
     anything. Importing exercises the real module with its real
     dependencies. */
  const builders = await import('./netlify/functions/submission-created.js');

  for (const [kind, isAmb] of [['institutional', false], ['ambassador', true]]) {
    const html = builders.emailHtml('Ama', 'https://x/confirm', isAmb);
    const text = builders.emailText('Ama', 'https://x/confirm', isAmb);
    for (const [fmt, out] of [['html', html], ['text', text]]) {
      ok(`opt-in ${fmt}, ${kind}: greets them by name`, /Ama/.test(out));
      ok(`opt-in ${fmt}, ${kind}: carries the confirm link`, out.includes('https://x/confirm'));
      ok(`opt-in ${fmt}, ${kind}: leaves no unrendered template hole`,
        !/\$\{/.test(out) && !/undefined/.test(out));
      if (isAmb) {
        ok(`opt-in ${fmt}, ambassador: promises the code, not a brief`,
          /code is issued straight\s*away/.test(out) && !/five working days/.test(out) &&
          !/architecture brief/.test(out));
      } else {
        ok(`opt-in ${fmt}, institutional: promises a named human, not a brief`,
          /named person/.test(out) && !/five working days|architecture brief/.test(out));
      }
    }
  }
  ok('opt-in subject follows the role',
    /Confirm your email and your ambassador code is issued/.test(
      readf('netlify/functions/submission-created.js')));

  // ── the panel beside the form follows the role ──
  const home = readf('index.html');
  ok('the form offers both next-step panels',
    /id="nextinst"/.test(home) && /id="nextamb"/.test(home));
  ok('the ambassador panel starts hidden and is revealed by the role',
    /id="nextamb" hidden/.test(home) && /roleSel\.addEventListener\('change', sync\)/.test(home));
  ok('the ambassador panel promises no five-day wait',
    !/id="nextamb"[^>]*>[^<]*(five working days|architecture brief)/.test(home));

  /* ── The withdrawn promise, guarded site-wide ──────────────────────
     He asked for "architecture brief within five working days" gone
     from everywhere, the brief included. Fixing the four places it
     appeared is not the same as stopping it coming back, so this walks
     every page and function rather than the ones changed that day. */
  const SHIPPED = [];
  (function walk(dir) {
    for (const e of fs.readdirSync(path.join(ROOT, dir || '.'), { withFileTypes: true })) {
      if (e.name === 'node_modules' || e.name === '.git' || e.name.startsWith('.')) continue;
      const rel = dir ? `${dir}/${e.name}` : e.name;
      if (e.isDirectory()) walk(rel);
      else if (/\.(html|js)$/.test(e.name)) SHIPPED.push(rel);
    }
  })('');
  ok('the sweep actually found the site', SHIPPED.length > 8, SHIPPED.length + ' files');
  const WITHDRAWN = [/five working days/i, /5 working days/i, /architecture brief/i,
                     /proposed scope for a pilot/i, /pilot scope/i];
  const offenders = [];
  for (const f of SHIPPED) {
    const t = readf(f);
    for (const re of WITHDRAWN) if (re.test(t)) offenders.push(`${f} (${re.source})`);
  }
  ok('the withdrawn promise appears nowhere that ships',
    offenders.length === 0, offenders.join('; '));

  /* The accessibility statement's own 2/10 working-day response time is a
     different commitment to a different audience, and stays. */
  ok('the accessibility response time is untouched',
    /acknowledge within 2 working days and respond substantively within 10/.test(
      readf('accessibility/index.html')));
}

/* ── Allowances, and the rate a buyer works out by dividing ─────────
   Until 26 December 2026 the packages charged £766 to £1,183 a venture
   against £340 for a single founder, so buying in bulk cost two to
   three times more per venture than buying alone. The allowances were
   raised and Core lifted to £370 to end that. These check the page a
   buyer actually reads, not the plan file behind it. */
{
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const SOLO = 370;
  const LADDER = [
    ['Community Venture Hub',      7100,  20, 'member ventures'],
    ['Incubator Coaching Pack',    9600,  27, 'founders'],
    ['Accelerator Suite',         16000,  46, 'startups'],
    ['Campus Startup Portal',     22400,  64, 'student ventures'],
    /* Priced, but no longer published: scoped packages are contracted one
       at a time. The economics below still has to hold — a rate that
       undercut the ladder would be wrong whether or not anyone can read
       it — so the arithmetic is checked and the page is not. */
    ['NGO Empower Pack',          25600,  74, 'enterprises',           true],
    ['Portfolio Intelligence',    30400,  88, 'portfolio companies',   true],
    ['Corporate Venture Builder', 38300, 110, 'ventures',              true],
    ['Customer Origination Pack', 46200, 133, 'business customers',    true],
    ['White-label deployment',    71100, 206, 'ventures',              true]
  ];
  for (const [name, price, allow, noun, scoped] of LADDER) {
    if (scoped) {
      ok(`${name} publishes no allowance`,
         !html.includes(`${allow} ${noun} a year`), `${allow} ${noun} a year is still on the page`);
    } else {
      ok(`${name} states its ${allow}-${noun.split(' ')[0]} allowance`,
         html.includes(`${allow} ${noun} a year`), `${allow} ${noun} a year`);
    }
    const per = price / allow;
    ok(`${name} works out below the solo price (£${per.toFixed(2)})`,
       per <= SOLO, `£${per.toFixed(2)} a venture against £${SOLO} solo`);
  }
  ok('the sovereign card publishes no venture floor',
     !/206 ventures a year/.test(html), 'the figure is contracted, not advertised');
  ok('the sovereign rate is inside the band like every other package',
     Math.round((71100 / 206) * 100) / 100 === 345.15 && 71100 / 206 <= SOLO,
     'a rate below £345.15 would undercut the whole ladder');
  ok('no card still carries an old allowance',
     !/(6 member ventures|10 founders|20 startups|25 student ventures|30 enterprises|35 portfolio companies|50 ventures a year|60 business customers|80 ventures a year)/.test(html));
}

/* ── The comparison page ────────────────────────────────────────────
   Naming twelve competitors with their prices is comparative
   advertising, and a stale price is the first thing a competitor or a
   procurement team checks. One vendor on this page changed its prices
   four times in the ninety days to late December 2026, so the page
   carries the date it was checked and this fails the build when that
   date goes stale rather than letting it rot quietly. */
{
  const cmp = fs.readFileSync(path.join(ROOT, 'compare/index.html'), 'utf8');

  const m = cmp.match(/PRICES CHECKED (\d{1,2} [A-Z]+ \d{4})/);
  ok('the page says when the prices were checked', !!m, 'no checked-on date in the header');
  if (m) {
    const checked = new Date(m[1].replace(/([A-Z])([A-Z]+)/g, (_, a, b) => a + b.toLowerCase()));
    const days = Math.floor((Date.now() - checked.getTime()) / 86400000);
    ok(`the competitor prices were checked within 90 days (${days} days ago)`,
       days >= 0 && days <= 90,
       `checked ${m[1]} — re-verify each vendor's published price and update the date`);
  }

  /* Only vendors actually verified may be named. The four founder-kit
     products in the source document could not be verified against any
     independent source, and a different, established Founderkit exists,
     so naming them risked both an unverifiable claim and a confusion. */
  for (const v of ['Stripe Atlas', 'Firstbase', 'doola', 'LivePlan', 'Upmetrics',
                   'VentureKit', 'PrometAI', 'IdeaBuddy']) {
    ok(`${v} is on the comparison`, cmp.includes(v));
  }
  ok('no unverifiable founder kit is named', !/founderkit/i.test(cmp),
     'these could not be verified and collide with an unrelated product of the same name');

  /* The page must not undercut the ladder it is comparing against. */
  ok('it quotes the current solo price', /&pound;370\/yr/.test(cmp));
  ok('and the entry institutional price', /institutional packages from &pound;7,100\/yr/.test(cmp));
  ok('it publishes no top-of-range figure', !/&pound;71,100/.test(cmp),
     'the largest deployments are contracted individually');
  ok('and says how those are priced', /priced on scope/i.test(cmp));
  ok('it carries no superseded price', !/£340|£990|£71,000|£38,000/.test(cmp));

  /* The guardrails are stated on the homepage under "And what it will not
     do" and again in the Terms, in better-framed sentences; repeating them
     here was redundant, so they were removed from this page on 27 December
     2026. This holds the homepage statement in place, because that is now
     the one a reader relies on. */
  const home = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  ok('the homepage still states what the platform will not do',
     /And what it will not do/i.test(home)
     && /does not file your incorporation/i.test(home)
     && /does not send investor outreach/i.test(home));
  ok('the comparison does not repeat them', !/What we will not claim/i.test(cmp));
  ok('it still says where a competitor is the better answer',
     /better answer/i.test(cmp));

  /* The last column used to ask "Files the company?", which answered No for
     us and Yes for a formation agent — an honest fact that read as a
     shortfall and said nothing about the chain it sits in. It now says what
     a buyer actually receives, ongoing work included. */
  ok('the final column says what you get', /What you get<\/th>/.test(cmp));
  ok('it no longer reduces the offer to who files', !/Files the company\?/i.test(cmp));
  for (const got of ['five-method valuation', 'published at a real address',
                     'incorporation pack', 'year-end accounts', 'first of each month',
                     'for as long as you subscribe']) {
    ok(`the offer names: ${got}`, cmp.includes(got));
  }
  ok('and it still says plainly that the founder submits the filing',
     /for you to submit/.test(cmp));
  ok('the page is reachable from the site',
     fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8').includes('compare/index.html'));
}

/* ── Two offerings, told apart ──────────────────────────────────────
   A ninety-day pilot and a scoped deployment are different asks: one is
   how an institution decides, the other is what it buys once decided.
   Both used to arrive at a single form headed "Scope a deployment",
   which told a ministry asking for a pilot it had come to the wrong
   place. Separated on 27 December 2026. */
{
  const home  = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const pilot = fs.readFileSync(path.join(ROOT, 'pilot/index.html'), 'utf8');

  ok('the pilot has a page of its own', pilot.length > 2000 && /ninety-day institutional pilot/i.test(pilot));
  ok('it sets out both tracks', /Track A/.test(pilot) && /Track B/.test(pilot));
  ok('it states the fee is credited in full on conversion',
     /entire pilot fee is credited against year one/i.test(pilot));
  ok('it says Track B never delays day-90 sign-off', /never delay sign-off on Track A/i.test(pilot));
  ok('it tells a decided buyer to scope a deployment instead',
     /scope a deployment<\/a> instead/i.test(pilot));

  /* Separate means separate. The first attempt re-titled one shared form
     from a query string, so both offers still arrived at
     ventureosai.com/#join and the owner rightly rejected it. The pilot now
     has its own page, its own form, its own Netlify form name and its own
     fields; the homepage form is the deployment form and nothing else. */
  ok('the pilot page carries a form of its own',
     /<form[^>]+name="pilot"/.test(pilot) && /data-netlify="true"/.test(pilot));
  ok('that form submits under its own name',
     /name="form-name" value="pilot"/.test(pilot));
  ok('it asks the things a pilot needs and the deployment form does not',
     /name="founders_estimate"/.test(pilot) && /name="outcome_owner"/.test(pilot)
     && /name="country"/.test(pilot));
  ok('the pilot no longer sends anyone to the shared form to enquire',
     !/ask=pilot/.test(pilot) && !/ask=pilot/.test(home),
     'both offers used to land on the same section');
  ok('the homepage form is the deployment form and only that',
     /name="form-name" value="waitlist"/.test(home)
     && /name="enquiry" value="deployment"/.test(home));
  ok('the shared form no longer re-dresses itself',
     !/OFFERINGS/.test(home) && !/setOffering/.test(home),
     'one form wearing two hats is what was rejected');
  ok('the pilot page still points a decided buyer at the deployment form',
     /scope a deployment<\/a> instead/.test(pilot));
  ok('every pilot call to action goes to the pilot page',
     /href="pilot\/index\.html"/.test(home)
     && !/href="#join"[^>]*>\s*Request an institutional pilot/i.test(home));

  /* The label on that button was invisible on the live page: `.doc a` sets
     the link colour at a higher specificity than `.btn-go`, so dark green
     text rendered on the dark green button. */
  ok('a button inside the document body keeps a readable label',
     /\.doc a\.btn-go[^{]*\{color:#fff\}/.test(pilot),
     '.doc a outranks .btn-go and made the label invisible');
  ok('the pilot page has the form styles its template lacks',
     /\.field label\{/.test(pilot) && /input\[type=text\]/.test(pilot));

  /* The pilot form launched without a country list or a phone number: it
     asked for the country as free text and never asked how to reach
     anyone. A pilot is a conversation, so the number is required here
     even though it is optional on the deployment form. */
  ok('the pilot asks for the country from the same worldwide list',
     /<select id="pc" name="country" required><\/select>/.test(pilot)
     && /const COUNTRIES = \[/.test(pilot));
  ok('that list is the full one, not a shortened copy',
     (pilot.match(/\["[^"]+","\+\d+","[A-Z]{2}"\]/g) || []).length > 240,
     String((pilot.match(/\["[^"]+","\+\d+","[A-Z]{2}"\]/g) || []).length) + ' countries');
  ok('the same list the deployment form uses',
     (pilot.match(/\["[^"]+","\+\d+","[A-Z]{2}"\]/g) || []).length
       === (home.match(/\["[^"]+","\+\d+","[A-Z]{2}"\]/g) || []).length,
     'the two lists must not drift apart');
  ok('it takes a full international number',
     /name="dial_code"/.test(pilot) && /name="phone"/.test(pilot) && /type="tel"/.test(pilot));
  ok('and requires it, unlike the deployment form',
     /id="pp"[^>]*required/.test(pilot));
  ok('choosing a country sets the dialling code',
     /o\.dataset\.dial/.test(pilot));
  ok('the dialling pair is laid out, not stacked raw',
     /\.telrow\{/.test(pilot));

  /* Verification: the pilot form goes through the same double opt-in as
     every other submission. There is no SMS or one-time-code step
     anywhere on this site, and nothing here should imply there is. */
  const sub = fs.readFileSync(path.join(ROOT, 'netlify/functions/submission-created.js'), 'utf8');
  ok('a pilot submission is verified by the same signed email link',
     /CONFIRM_SECRET/.test(sub) && /createHmac/.test(sub)
     && !/role/.test(sub.match(/const email = [\s\S]{0,400}/)[0]),
     'the handler must not require a field the pilot form does not have');
  ok('no page claims a verification step that does not exist',
     !/(verification code|one-time code|SMS code|OTP)/i.test(pilot));

  ok('the reply and the notification tell the three apart',
     fs.readFileSync(path.join(ROOT, 'netlify/functions/submission-created.js'), 'utf8')
       .includes('PILOT_LINE_HTML')
     && /PILOT REQUEST/.test(fs.readFileSync(path.join(ROOT, 'netlify/functions/confirm.js'), 'utf8'))
     && /DEPLOYMENT ENQUIRY/.test(fs.readFileSync(path.join(ROOT, 'netlify/functions/confirm.js'), 'utf8')));

  /* Removed 27 December 2026: volunteering the absence of a certification
     in a footer on every page gave an evaluator a reason to stop reading.
     Nothing on the site claims the certification either, so removing the
     disclaimer creates no false impression — this holds that line. */
  for (const f of ['index.html', 'about/index.html', 'compare/index.html',
                   'pilot/index.html', 'terms/index.html', 'privacy/index.html']) {
    const t = fs.readFileSync(path.join(ROOT, f), 'utf8');
    ok(`${f} does not volunteer the certification gap in its footer`,
       !/independent security certification \(ISO 27001\) is a goal/i.test(t));
    ok(`${f} claims no certification it does not hold`,
       !/(ISO ?27001[- ]?(certified|accredited)|we are ISO)/i.test(t));
  }
  ok('the footer still says data is processed under UK GDPR',
     /processed under UK GDPR/.test(home));

  /* Removed 27 December 2026 for the same reason as the footer line: an
     evaluator met it as a headline on the About page rather than as small
     print. Swept site-wide, not just where it was found. */
  for (const f of fs.readdirSync(ROOT, { withFileTypes: true })
                    .flatMap(e => e.isDirectory() && !e.name.startsWith('.') && e.name !== 'node_modules'
                      ? [path.join(e.name, 'index.html')] : (e.name.endsWith('.html') ? [e.name] : []))
                    .filter(f => fs.existsSync(path.join(ROOT, f)))) {
    const t = fs.readFileSync(path.join(ROOT, f), 'utf8');
    ok(`${f} volunteers no certification gap`,
       !/independent security certification/i.test(t) && !/ISO ?27001/i.test(t));
  }
  ok('the About page still says what it does not claim',
     /What we do not claim/.test(fs.readFileSync(path.join(ROOT, 'about/index.html'), 'utf8'))
     && /will not invent them/.test(fs.readFileSync(path.join(ROOT, 'about/index.html'), 'utf8')),
     'the box must keep its remaining statement rather than be emptied');
}

/* ── One footer, on every page ──────────────────────────────────────
   The footer is copied into each page rather than shared, so every time
   a page was added it went into the homepage footer and nowhere else.
   By 27 December 2026 nine pages were missing Start a venture,
   Institutional pilots, Ambassador Terms and How we compare, and the
   suite passed throughout because nothing compared them.

   This compares every page's footer against the homepage's, link for
   link, and resolves every path from the page it sits on — a footer
   copied down a level with the paths unchanged is the obvious way to
   "fix" this and leaves every link broken. */
{
  const pagesOf = (dir) => fs.readdirSync(path.join(ROOT, dir || '.'), { withFileTypes: true })
    .flatMap(e => {
      if (e.isDirectory()) {
        if (e.name.startsWith('.') || e.name === 'node_modules') return [];
        const inner = path.join(e.name, 'index.html');
        return fs.existsSync(path.join(ROOT, inner)) ? [inner] : [];
      }
      return e.name.endsWith('.html') ? [e.name] : [];
    });
  const pages = pagesOf('').sort();
  const footerOf = (f) => (fs.readFileSync(path.join(ROOT, f), 'utf8')
    .match(/<footer[\s\S]*?<\/footer>/) || [null])[0];
  const labels = (foot) => (foot.match(/<a [^>]*>([^<]+)<\/a>/g) || [])
    .map(a => a.replace(/<[^>]*>/g, '').trim());

  const home = footerOf('index.html');
  ok('the homepage has a footer', !!home);
  const want = labels(home);
  ok('it carries the full link set', want.length === 16, String(want.length));

  ok('the sweep found every page', pages.length >= 10, pages.join(', '));
  for (const f of pages) {
    const foot = footerOf(f);
    ok(`${f} has a footer`, !!foot);
    if (!foot) continue;
    const got = labels(foot);
    const missing = want.filter(l => !got.includes(l));
    ok(`${f} carries the same footer links as the homepage`,
       missing.length === 0 && got.length === want.length,
       missing.length ? 'missing: ' + missing.join(', ') : got.length + ' vs ' + want.length);

    /* Every path resolved from where the page actually sits. */
    const broken = [];
    for (const h of (foot.match(/href="([^"]*)"/g) || []).map(x => x.slice(6, -1))) {
      if (/^(https?:|mailto:|tel:)/.test(h)) continue;
      const target = h.split('#')[0];
      if (!target) continue;
      if (!fs.existsSync(path.join(ROOT, path.dirname(f), target))) broken.push(h);
    }
    ok(`${f} footer links all resolve`, broken.length === 0, broken.join(', '));

    /* The company and regulatory lines are the point of a footer. */
    ok(`${f} footer names the company and its number`,
       /Sceamdo Technologies Ltd/.test(foot) && /07955856/.test(foot));
    ok(`${f} footer carries the ICO registration`, /ZC297465/.test(foot));
  }
}

/* ── The compare page sells the whole engine ────────────────────────────
   The WHAT YOU GET cell named about 15 of the 60 artefacts the engine
   defines, and left seven engines out entirely — the whole investor set
   among them, which is the strongest card against the AI planners. The
   capability table had no row for investor materials at all, so the one
   contest VentureOS AI wins outright had nowhere to be won. Fixed 27
   December 2026. These names are the owner's wording and the engine's
   artefact list; the engine is the source of truth for both. */
{
  const cmp = fs.readFileSync(new URL('./compare/index.html', import.meta.url), 'utf8');

  /* Scoped to the WHAT YOU GET cell, not the page. The investor artefacts
     are named in the capability row too, so a page-wide includes() passed
     even with the cell emptied — the negative control caught it. */
  const cell = (cmp.match(
    /<tr><th scope="row">VentureOS&nbsp;AI<\/th>[\s\S]*?<td>Any country<\/td><td>([\s\S]*?)<\/td><\/tr>/
  ) || [, ''])[1];
  ok('the VentureOS AI row has a WHAT YOU GET cell', cell.length > 800);

  for (const claim of [
    'sixteen-slide pitch deck', 'investor one-pager', 'two-page visual brochure',
    'branded visuals pack', 'outreach email templates',
    'call script with an objection handler',
    'targeting map of thirty to a hundred named funds',
    'investor readiness scorecard', 'funding strategy map', 'maturity heatmap',
    'pitch readiness checklist', 'downloadable bundle', 'invoice template',
    'Prior-art and trade mark', 'listing copy', 'commercial partner maps'
  ]) ok(`the cell names the ${claim}`, cell.includes(claim));

  ok('the capability table has an investor-materials row',
     cmp.includes('<th scope="row">Investor materials</th>'));

  /* The AI planners ship a deck too — LivePlan added a Pitch Presentation
     and PrometAI a deck export during 2026. Claiming they have none would
     be the same error as underselling our own set, pointing the other way. */
  ok('the AI-planner column is not credited with no deck',
     !/Investor materials[\s\S]{0,400}?<td>None\.<\/td>\s*<td>None\.<\/td>/.test(cmp));
  ok('LivePlan is credited with its pitch presentation', cmp.includes('a pitch presentation exported to PDF or PowerPoint'));
  ok('PrometAI is credited with its deck export', cmp.includes('a pitch deck export'));

  /* The owner's agreed wording, which the homepage uses. */
  const ours = [...cmp.matchAll(/three-statement ([a-z]+)/g)].map(m => m[1]);
  ok('every mention of our model says "financial model"',
     ours.filter(w => w !== 'financial').length === 1,
     'the one exception is LivePlan\'s own "three-statement forecast"');
  for (const f of ['index.html', 'pilot/index.html', 'compare/index.html']) {
    const t = fs.readFileSync(new URL('./' + f, import.meta.url), 'utf8');
    ok(`${f} never shortens it to "three-statement model"`, !t.includes('three-statement model'));
  }
}


/* ── Dev files are not published, and the header fits ───────────────────
   publish = "." serves the repository root, so everything beside the
   pages was public too. /tests-brand.mjs — this file — is a specification
   in all but name: it lists the engine's artefacts, the price ladder and
   the competitor positioning. It is now deleted during the build, and the
   files that must stay for the build are refused by forced rules.
   Fixed 27 December 2026. */
{
  const toml = fs.readFileSync(new URL('./netlify.toml', import.meta.url), 'utf8');

  /* Every test file at the root, not just this one — the publish
     directory is the repository root, so each is otherwise served. */
  const buildCmd = (toml.match(/command\s*=\s*"([^"]*)"/) || [, ''])[1];
  for (const f of fs.readdirSync(new URL('.', import.meta.url))
         .filter((n) => /^tests-.*\.mjs$/.test(n)))
    ok(`the build removes ${f} from the deploy`, buildCmd.includes(f));
  const tblk = toml.split('[[redirects]]').slice(1)
    .find((b) => /from\s*=\s*"\/tests-\*"/.test(b));
  ok('and the /tests-* path is refused', !!tblk && /status\s*=\s*404/.test(tblk) && /force\s*=\s*true/.test(tblk));

  /* Each [[redirects]] block is checked on its own. The first version
     used one regex across the file and a neighbouring block's force =
     true satisfied a rule whose own force had been turned off — the
     negative control caught it. */
  const blocks = toml.split('[[redirects]]').slice(1);
  const ruleFor = path => blocks.find(b => new RegExp('from\\s*=\\s*"' +
    path.replace(/[.*/]/g, c => '\\' + c) + '"').test(b));

  for (const p of ['/tests-brand.mjs', '/package.json', '/package-lock.json',
                   '/netlify.toml', '/netlify/*']) {
    const blk = ruleFor(p);
    ok(`${p} has a rule of its own`, !!blk);
    ok(`${p} is refused with 404`, !!blk && /status\s*=\s*404/.test(blk));
    ok(`${p} forces it, so the file cannot win`, !!blk && /force\s*=\s*true/.test(blk));
  }

  /* The functions answer on /.netlify/functions/*, a different path from
     the /netlify/* source directory blocked above. If that were ever
     blocked the whole signup flow would go down silently. */
  ok('the functions path is not caught by the source-directory rule',
     !/from\s*=\s*"\/\.netlify/.test(toml) || !/from\s*=\s*"\/\.netlify\/[\s\S]{0,120}?status\s*=\s*404/.test(toml));
  ok('the confirm route still reaches its function',
     /from\s*=\s*"\/confirm"[\s\S]{0,120}?status\s*=\s*200/.test(toml));

  /* The header needs 893px but the nav only collapsed at 780, so every
     page scrolled sideways between 781 and 900. */
  const pages = fs.readdirSync(new URL('.', import.meta.url))
    .filter(f => f.endsWith('.html'))
    .concat(fs.readdirSync(new URL('.', import.meta.url), { withFileTypes: true })
      .filter(d => d.isDirectory() && !['netlify', 'node_modules', '.git'].includes(d.name))
      .map(d => d.name + '/index.html'))
    .filter(f => { try { fs.accessSync(new URL('./' + f, import.meta.url)); return true; }
                   catch { return false; } });

  let checked = 0;
  for (const f of pages) {
    const t = fs.readFileSync(new URL('./' + f, import.meta.url), 'utf8');
    if (!t.includes('navtoggle')) continue;
    checked++;
    ok(`${f} collapses its header through the 781-960 band`,
       t.includes('@media (min-width:781px) and (max-width:960px)'));
    ok(`${f} keeps Sign in reachable once collapsed`,
       /\(min-width:781px\) and \(max-width:960px\)\{[\s\S]{0,600}?\.nav-signin\{display:block\}/.test(t));
  }
  ok('every page with a nav was checked', checked === 11);
}


/* ── Every table scrolls inside its own box ─────────────────────────────
   A table with no wrapper makes its own minimum width the page's minimum
   width. The four-column storage table on /cookies/ measured 457px and
   dragged the whole 390px layout sideways, sidebar and all. Five tables
   across three pages had no wrapper; only one had content long enough to
   show it yet. Wrapped 27 December 2026.

   Checked per table, by walking the markup, rather than with one regex
   over the file — two guards earlier today passed because a neighbouring
   block satisfied them. */
{
  const dir = new URL('.', import.meta.url);
  const files = fs.readdirSync(dir).filter(f => f.endsWith('.html'))
    .concat(fs.readdirSync(dir, { withFileTypes: true })
      .filter(d => d.isDirectory() && !['netlify', 'node_modules', '.git'].includes(d.name))
      .map(d => d.name + '/index.html'))
    .filter(f => { try { fs.accessSync(new URL('./' + f, import.meta.url)); return true; }
                   catch { return false; } });

  let tables = 0;
  for (const f of files) {
    const t = fs.readFileSync(new URL('./' + f, import.meta.url), 'utf8');
    const opens = [...t.matchAll(/<table[^>]*>/g)];
    if (!opens.length) continue;

    for (const m of opens) {
      tables++;
      /* The nearest open tag before this table must be the wrapper. */
      const before = t.slice(0, m.index);
      const lastDiv = before.lastIndexOf('<div');
      const wrapped = lastDiv !== -1 &&
        /^<div[^>]*class="[^"]*\bscroll\b/.test(before.slice(lastDiv));
      ok(`${f}: the table at ${m.index} sits in a scroll wrapper`, wrapped);
    }

    ok(`${f} carries the scroll rule`, /\.scroll\{[^}]*overflow-x:auto/.test(t));
    ok(`${f} lets the column shrink`, /\.doc\{[^}]*min-width:0/.test(t));
  }
  ok('every table on the site was checked', tables === 7);
}


/* ── The pilot response agent, and branded email ────────────────────────
   A confirmed pilot request used to produce a bare field table and
   "Reply to this email". It now produces a priced draft he reviews and
   sends. Built 27 December 2026.

   The arithmetic is deterministic so it can be asserted; that is the
   whole reason there is no model in it. */
{
  const P = await import('./netlify/functions/_pilotreply.js');
  const E = await import('./netlify/functions/_email.js');
  const R = await import('./netlify/functions/pilot-review.js');

  /* The figures, against the ladder as published. */
  for (const [founders, pkg, annual, pilot] of [
    [20, 'Community', '£7,100', '£1,775'],
    [64, 'Campus', '£22,400', '£5,600'],
    [206, 'White-label deployment', '£71,100', '£17,775']
  ]) {
    const sh = P.shape(founders);
    ok(`${founders} founders price as ${pkg}`, sh.package === pkg);
    ok(`${founders} founders cost ${annual} a year`, P.money(sh.annual) === annual);
    ok(`${founders} founders pilot at ${pilot}`, P.money(sh.pilot) === pilot);
    ok(`${founders}: the pilot is a quarter of the annual`, sh.pilot === Math.round(sh.annual / 4));
    ok(`${founders}: the balance is the rest`, sh.balance === sh.annual - sh.pilot);
  }

  /* A cohort is placed in a package that can hold it, never a smaller one. */
  for (const n of [1, 5, 19, 21, 47, 130, 205]) {
    const sh = P.shape(n);
    ok(`${n} founders get a package with room for them`, sh.ventures >= n);
  }

  /* Every per-venture rate stays inside the published band. */
  for (const p of P.LADDER) {
    /* Rounded, because the published rate is: £71,100 over 206 is
       £345.1456, which the site and the ladder both state as £345.15. */
    const per = Math.round(p.price / p.ventures);
    ok(`${p.name} sits in the published band`, per >= 34515 && per <= 35556);
  }

  /* Above the ladder: the rate, never the total. This is the one that
     matters — a seven-figure number inferred from a field that asks
     about founders, not ventures, is a number he would be held to. */
  const big = P.shape(10000);
  ok('10,000 founders is treated as above the ladder', big.withinLadder === false);
  ok('the rate is the published floor', big.ratePerVenture === 34515);
  const bigDraft = P.draft({ first_name: 'A', organisation: 'B', country: 'C' }, big);
  ok('the above-ladder draft states the rate', bigDraft.includes('£345.15 a venture'));
  ok('the above-ladder draft carries no total',
     !bigDraft.includes('3,451,500') && !/£[\d,]{9,}/.test(bigDraft));
  ok('the above-ladder draft asks the volume question',
     /number of ventures you expect/.test(bigDraft));
  ok('the indicative total exists for his eyes only',
     big.indicativeAnnualIfVentures === 10000 * 34515);

  /* No number at all must never produce a priced reply. */
  const none = P.draft({ first_name: 'A' }, P.shape('')); 
  ok('a missing volume produces no price', !/£/.test(none));
  ok('a missing volume asks for the number', /how many ventures/.test(none));

  /* The setup fee is computed across the approved 20-50% band rather
     than flat. Flat £15,000 would be 211% of Community's annual; flat
     21.1% would be £1,498 for work that does not shrink with the cohort. */
  ok('the sovereign tier reproduces the approved £15,000', P.shape(206).setup === 1500000,
     'the rule is not special-cased there: 21.1% of £71,100 rounds to it');
  ok('the smallest package pays the top of the band', P.shape(20).setup === 355000);

  let prev = 0;
  for (const p of P.LADDER) {
    const sh = P.shape(p.ventures);
    ok(`${p.name}: setup never exceeds the annual fee`, sh.setup < sh.annual);
    ok(`${p.name}: setup sits inside the 20-50% band`,
       sh.setup / sh.annual >= 0.20 && sh.setup / sh.annual <= 0.50);
    ok(`${p.name}: setup does not fall as the package grows`, sh.setup >= prev);
    prev = sh.setup;
  }

  /* No draft may carry the marker any more; the send-time refusal stays
     as a net for a hand-edited body. */
  for (const n of [1, 20, 64, 206, 10000])
    ok(`${n} founders: the draft carries a figure, not a hole`,
       !P.draft({ first_name: 'A' }, P.shape(n)).includes(P.SETUP_MARK));
  ok('the review page still refuses a body containing the marker',
     fs.readFileSync(new URL('./netlify/functions/pilot-review.js', import.meta.url), 'utf8')
       .includes('body.includes(SETUP_MARK)'));

  /* A pilot is institutional. One founder priced against Core would quote
     a £3,550 setup fee on a £370 subscription. */
  ok('a one-founder pilot floors at the smallest institutional package',
     P.shape(1).package === 'Community');
  ok('and reads as one founder, not one founders',
     /covers the 1 founder you named/.test(P.draft({ first_name: 'A' }, P.shape(1))));


  /* The reply quoted a fee and never said how to pay it. An institution
     at this size pays on invoice through procurement, and there is no
     pilot price on the payment account to link to: the ten live
     products are the annual packages. */
  for (const n of [20, 100, 206, 10000, '']) {
    const d = P.draft({ first_name: 'A', organisation: 'B', country: 'C' }, P.shape(n));
    ok(`${n || 'no volume'}: the draft says how it is paid`, /settled by bank transfer/.test(d));
    ok(`${n || 'no volume'}: it asks for the billing details`, /Billing details for the invoice/.test(d));
    ok(`${n || 'no volume'}: it asks about a purchase order`, /purchase-order reference/.test(d));
    /* Bank details must never travel in an email. */
    ok(`${n || 'no volume'}: it states a payment deadline`,
       new RegExp('payable within\\s+' + P.PAYMENT_DAYS + ' days').test(d));
    ok(`${n || 'no volume'}: the start is tied to cleared funds, not the deadline`,
       /whichever is the later/.test(d));
    ok(`${n || 'no volume'}: the quote does not stay open for ever`,
       new RegExp('holds for ' + P.PAYMENT_DAYS + ' days').test(d));
  }
  /* Within the ladder the invoiced amount is the pilot fee itself. */
  ok('the transferred amount is the pilot fee', /£9,575 is settled by bank transfer/.test(
     P.draft({ first_name: 'A' }, P.shape(100))));
  ok('above the ladder it names no figure', /The pilot fee is settled by bank transfer/.test(
     P.draft({ first_name: 'A' }, P.shape(10000))));

  /* ── The bank details are not in the repository ──────────────────────
     github.com/VentureOSAI/ventureosai-landing is public, so anything
     written into a tracked file is published and stays in the history.
     They are read from the environment. */
  ok('the bank fields are read from the environment', P.BANK_FIELDS.length === 6);
  const tracked = fs.readdirSync(new URL('./netlify/functions/', import.meta.url))
    .filter((n) => n.endsWith('.js')).map((n) => 'netlify/functions/' + n)
    .concat(['tests-brand.mjs']);
  for (const f of tracked) {
    const src = fs.readFileSync(new URL('./' + f, import.meta.url), 'utf8');
    ok(`${f} holds no real sort code`, !/\b\d{2}-\d{2}-\d{2}\b/.test(src.replace(/00-00-00/g, '')));
    ok(`${f} holds no real IBAN`, !/\bGB\d{2}\s?[A-Z]{4}\b/.test(src.replace(/GB00 TEST/g, '')));
  }
  ok('the draft omits the block rather than inventing details',
     P.bankBlock('X', {}) === null);
  ok('and says so when they are missing',
     /account details are sent with the invoice/.test(
       (() => { const e = {}; const saved = { ...process.env };
         for (const k of P.BANK_FIELDS) delete process.env[k];
         const out = P.draft({ first_name: 'A' }, P.shape(100));
         Object.assign(process.env, saved); return out; })()));

  /* The review link is signed. */
  const tok = R.tokenFor('abc123');
  ok('a token round-trips', R.readToken(tok) === 'abc123');
  ok('a tampered signature is refused', R.readToken('abc123.' + 'a'.repeat(32)) === null);
  ok('a malformed token is refused', R.readToken('nope') === null);
  ok('an unsigned id is refused', R.readToken('abc123') === null);

  /* Branding. The logo must be a hosted raster: Gmail and Outlook drop
     inline SVG, so an SVG mark is simply absent where it matters most. */
  ok('the email logo exists', fs.existsSync(new URL('./assets/email-logo.png', import.meta.url)));
  const png = fs.readFileSync(new URL('./assets/email-logo.png', import.meta.url));
  ok('and it is a real PNG', png[1] === 0x50 && png[2] === 0x4E && png[3] === 0x47);
  /* Byte 25 of a PNG is the colour type; 6 is RGBA. Rendered on an
     opaque white background it looked right on the email's white card
     and showed as a white box on the review page's grey. */
  ok('the logo is transparent, not a white box', png[25] === 6,
     'colour type ' + png[25] + ', wanted 6 (RGBA)');

  const shells = {
    'the shell': E.shell({ heading: 'H', bodyHtml: '<p>x</p>' }),
    'the pilot reply': P.draftHtml(P.draft({ first_name: 'A' }, P.shape(64)))
  };
  for (const [what, html] of Object.entries(shells)) {
    ok(`${what} carries the logo`, html.includes('/assets/email-logo.png'));
    ok(`${what} carries no inline SVG`, !html.includes('<svg'));
    ok(`${what} states the company`, html.includes('07955856'));
    ok(`${what} states the ICO registration`, html.includes('ZC297465'));
  }

  /* Every sender goes through the shell rather than hand-rolled markup. */
  for (const f of ['confirm.js', 'submission-created.js', 'pilot-review.js']) {
    const src = fs.readFileSync(new URL('./netlify/functions/' + f, import.meta.url), 'utf8');
    ok(`${f} uses the shared shell`, /from '\.\/_email\.js'/.test(src));
    ok(`${f} hand-rolls no email document`, !/<!DOCTYPE html><html><body style="margin:0;padding:0;background/.test(src));
  }

  /* Reflow: a hard-wrapped source line must not become a <br> in prose,
     or every client breaks the sentence mid-line. */
  const htmlDraft = P.draftHtml(P.draft({ first_name: 'A', organisation: 'B', country: 'C' }, P.shape(64)));
  const prose = (htmlDraft.match(/Track A is live[\s\S]*?<\/p>/) || [''])[0];
  ok('prose paragraphs reflow instead of breaking', !prose.includes('<br>'));
  ok('the numbered asks keep their line breaks', /1\. A start date\.<br>/.test(htmlDraft));

  /* Nothing internal may be served. */
  const toml = fs.readFileSync(new URL('./netlify.toml', import.meta.url), 'utf8');
  const blks = toml.split('[[redirects]]').slice(1);
  const blk = blks.find((b) => /from\s*=\s*"\/node_modules\/\*"/.test(b));
  ok('node_modules is refused', !!blk && /status\s*=\s*404/.test(blk) && /force\s*=\s*true/.test(blk));
  ok('node_modules is not committed',
     fs.readFileSync(new URL('./.gitignore', import.meta.url), 'utf8').includes('node_modules'));
  ok('the review page refuses indexing',
     fs.readFileSync(new URL('./netlify/functions/pilot-review.js', import.meta.url), 'utf8')
       .includes('noindex'));
}


/* ── The two forms say what they are ────────────────────────────────────
   The deployment form on the homepage still carried "Request a pilot
   conversation" on its submit button, left from when the pilot and the
   deployment were one form. An institution scoping a deployment was
   being asked to request a pilot. Corrected 27 December 2026.

   Checked in both places a label lives: the markup, and the JavaScript
   that restores it after a failed submit — the first fix missed the
   second, so one failed send would have put the wrong word back. */
{
  const home = fs.readFileSync(new URL('./index.html', import.meta.url), 'utf8');
  const pilotPage = fs.readFileSync(new URL('./pilot/index.html', import.meta.url), 'utf8');

  const labelOf = (src) => (src.match(/<button[^>]*type="submit"[^>]*>([\s\S]*?)<\/button>/) || [, ''])[1]
    .replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();

  ok('the homepage form submits as a deployment', labelOf(home) === 'Scope a deployment');
  ok('the pilot form submits as a pilot', labelOf(pilotPage) === 'Request an institutional pilot');
  ok('the two submit labels are not the same', labelOf(home) !== labelOf(pilotPage));

  ok('the homepage never offers a pilot conversation', !home.includes('pilot conversation'));
  ok('its label matches the heading the CTAs use', home.includes('>Scope a deployment<'));

  /* Every restored label must match the button it restores. */
  for (const [name, src] of [['index.html', home], ['pilot/index.html', pilotPage]]) {
    const restores = [...src.matchAll(/btn\.textContent = '([^']+)'/g)]
      .map((m) => m[1]).filter((t) => !/…|\.\.\./.test(t));
    for (const r of restores)
      ok(`${name}: the JS restores "${r}", which is the button's own label`, r === labelOf(src));
  }
}


/* ── The review page actually runs ──────────────────────────────────────
   It shipped returning { statusCode, headers, body } — the v1 Lambda
   shape — from a v2 handler, which Netlify rejects with "Function
   returned an unsupported value. Accepted types are 'Response' or
   'undefined'". Every visit was a 502. The route registered and the
   deploy was green, so nothing in the deploy record showed it; only
   invoking the handler does. These tests invoke it. */
{
  const R = await import('./netlify/functions/pilot-review.js');
  const B = await import('@netlify/blobs');
  const stubbed = typeof B.__stores !== 'undefined';
  ok('the suite runs with the blobs stub',
     stubbed, 'run it as: node --import ./tests-loader.mjs tests-brand.mjs');

  /* Structural: a v2 function must never return the v1 object. */
  for (const f of fs.readdirSync(new URL('./netlify/functions/', import.meta.url))
         .filter((n) => n.endsWith('.js'))) {
    const src = fs.readFileSync(new URL('./netlify/functions/' + f, import.meta.url), 'utf8');
    const isV2 = /export\s+const\s+config\s*=/.test(src) && /export\s+default/.test(src);
    if (!isV2) continue;
    ok(`${f} is a v2 function and returns Response, never statusCode`,
       !/statusCode\s*:/.test(src),
       'a v2 handler returning the v1 object answers 502');
  }

  if (stubbed) {
    const store = B.getStore({ name: 'waitlist' });
    const id = 'testdraft1';
    const rec = {
      id, created_at: new Date().toISOString(), email: 'minister@example.gov',
      organisation: 'Ministry of Enterprise', country: 'Ghana', founders: '64',
      subject: 'Your ninety-day pilot — Ghana, Campus',
      body: 'Dear Ama,\n\nSETUP\n£9,650 once.\n\nMohammad Bukkar'
    };
    await store.setJSON(R.keyFor(id), rec);
    const url = 'https://ventureosai.com/pilot-review?t=' + R.tokenFor(id);

    const res = await R.default(new Request(url));
    ok('a valid link returns a Response', res instanceof Response);
    ok('and renders', res.status === 200, 'got ' + res.status);
    const html = await res.text();
    ok('the page names the organisation', html.includes('Ministry of Enterprise'));
    ok('the page shows the package', html.includes('Campus'));
    ok('the page shows the pilot fee', html.includes('£5,600'));
    ok('the page shows the computed setup fee', html.includes('£9,650'));
    ok('the draft is editable', /<textarea[^>]*name="body"/.test(html));
    ok('the page refuses indexing', html.includes('noindex'));
    /* It is a VentureOS AI surface and carries the mark like the rest. */
    ok('the review page carries the logo', html.includes('/assets/email-logo.png'));
    ok('the review page carries the brand rule', /class="rule"/.test(html));
    ok('the review page states the company', html.includes('07955856'));
    ok('the review page states the ICO registration', html.includes('ZC297465'));
    ok('and is not cached', res.headers.get('cache-control') === 'no-store');

    /* The send is refused while a marker is in the body. */
    const bad = await R.default(new Request(url, { method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ body: 'Dear Ama, ' + (await import('./netlify/functions/_pilotreply.js')).SETUP_MARK }).toString() }));
    ok('a body carrying the marker is refused', bad.status === 400);

    /* A spent link is closed. */
    await store.setJSON(R.keyFor(id), { ...rec, sent_at: new Date().toISOString() });
    const spent = await R.default(new Request(url));
    ok('a link already used is closed', spent.status === 410);

    /* A forged token never reaches a draft. */
    const forged = await R.default(new Request('https://x/pilot-review?t=' + id + '.' + 'a'.repeat(32)));
    ok('a forged token is refused', forged.status === 410);
  }
}


/* ── Two silent failures made audible ───────────────────────────────────
   Both were cases where the system did something legitimate-looking and
   told nobody, which is the shape of fault that has cost the most time
   on this site. 27 December 2026. */
{
  /* The confirmation page told anyone who clicked a used link that there
     was "nothing more to do". True for a double click; false, and
     expensive, for someone who has just sent a second enquiry and
     reached for the older email — their new enquiry stays unconfirmed
     and no one is notified. */
  const conf = fs.readFileSync(new URL('./confirmed/index.html', import.meta.url), 'utf8');
  const already = (conf.match(/already:\s*\{[\s\S]*?\},/) || [''])[0];
  ok('the already-used message exists', already.length > 100);
  ok('it no longer says nothing more to do without qualifying it',
     !/Nothing more to do\./.test(already));
  ok('it tells them to open the most recent email',
     /most recent email/.test(already));
  ok('it explains that each enquiry has its own link',
     /own link/.test(already));

  /* The review page drops the account block when the bank variables are
     unset and falls back to wording that is legitimate — so the failure
     is invisible. Warned, not blocked. */
  const rv = fs.readFileSync(new URL('./netlify/functions/pilot-review.js', import.meta.url), 'utf8');
  ok('the review page checks whether the bank details are set', rv.includes('bankMissing()'));
  ok('it warns rather than refusing the send',
     /account details are not in this draft/.test(rv)
     && !/bankMissing\(\)[\s\S]{0,400}?return reply\(page\('Setup/.test(rv));
  ok('it names which variables are unset', rv.includes("missingBank.map(esc).join"));
  /* Several warnings can be true at once; the old chain showed one. */
  ok('warnings are a list, not a chain', /const warns = \[\]/.test(rv));
  ok('the dead setup-fee branch is gone', !/sh\.setupApproved \? '' :/.test(rv));
}


console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail?1:0);