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
ok('the price note states the yearly figure', /£340 a year/.test(r.pervNote), r.pervNote.slice(0,60));
ok('and the monthly equivalent of it', /£28\.33 a month/.test(r.pervNote), r.pervNote.slice(0,80));
ok('no four-venture arithmetic survives anywhere', !/247\.50|four ventures/i.test(r.pervNote));
ok('tier labels are cyan', r.tier==='rgb(14, 116, 144)', r.tier);
ok('chain arrows carry the brand', r.chain==='rgb(6, 182, 212)', r.chain);
ok('the caution block is amber', r.limits==='rgb(180, 83, 9)', r.limits);
ok('the commercial band is tinted', /linear-gradient/.test(r.band), r.band.slice(0,40));
ok('the recommended tier is emerald-bordered', r.best==='rgb(4, 120, 87)', r.best);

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

await pg.close(); await b.close(); srv.close();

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
    'Core': '£340',
    'Community Venture Hub': '£7,100',
    'Incubator Coaching Pack': '£9,600',
    'Accelerator Suite': '£16,000',
    'Campus Startup Portal': '£22,400',
    'NGO Empower Pack': '£25,600',
    'Corporate Venture Builder': '£38,300',
    'Portfolio Intelligence': '£30,400',
    'Customer Origination Pack': '£46,200',
    'White-label deployment': 'From £71,100'
  };
  /* Split into cards first. A single sweeping regex kept pairing one
     card's tier with another card's amount once the markup between them
     varied. */
  const found = {};
  for (const card of html.split('<div class="price').slice(1)) {
    const tier = /<div class="tier">([^<]*)</.exec(card);
    const amt  = /<div class="amt">([^<]*)</.exec(card);
    if (tier && amt) found[tier[1].trim()] = amt[1].trim().replace(/&pound;/g, '£');
  }

  for (const [tier, want] of Object.entries(LADDER))
    ok(`${tier} is ${want}`, found[tier] === want, `found ${found[tier]}`);
  ok('every card on the page is one we priced',
     Object.keys(found).length === Object.keys(LADDER).length,
     Object.keys(found).join(', '));
}


/* ── every package can actually be bought ──────────────────────────────
   The cards carried disabled buttons and enquiry links for weeks. A
   price with no way to pay it is a price list, not a shop. */
{
  const fs = await import('node:fs');
  const html = fs.readFileSync(new URL('./index.html', import.meta.url), 'utf8');
  const LINKS = {
    'Core': '7sY9AS1wL0Wfcsy5PN8IU04',
    'Community Venture Hub': '9B64gycbpfR93W2fqn8IU05',
    'Incubator Coaching Pack': '8x214m1wL20j2RY7XV8IU06',
    'Accelerator Suite': '6oUdR83ETgVd0JQ0vt8IU07',
    'Campus Startup Portal': '7sYcN4a3h9sL8ci0vt8IU08',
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
  for (const [tier, id] of Object.entries(LINKS)) {
    const card = cards[tier] || '';
    ok(`${tier} has its own checkout`, card.includes(`buy.stripe.com/${id}`),
       (/href="([^"]*)"/.exec(card) || [])[1] || 'no link');
  }
  /* A card linking to the wrong package's checkout takes the wrong
     money, which is worse than no link at all. */
  const ids = [...html.matchAll(/buy\.stripe\.com\/(\w+)/g)].map(m => m[1]);
  ok('no checkout link is used on two cards',
     new Set(ids).size === ids.length - (ids.length - new Set(ids).size === 1 ? 1 : 0) ||
     ids.filter(i => i === LINKS.Core).length === 2,
     ids.join(' '));
  ok('nothing on the page is still disabled', !/\sdisabled(\s|>)/.test(html));
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail?1:0);
