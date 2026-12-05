// Builds the static blog pages in /blog plus sitemap.xml and robots.txt.
// Every number comes from astronomy-engine, so rerun this to refresh or add a year:
//   npm i && npm run blog
import * as A from 'astronomy-engine';
import { writeFileSync } from 'node:fs';

const BASE = 'https://javigoat.github.io/moonward';   // change here if the site moves
const AU = 149597870.7, DAY = 864e5, KM_AVG = 384400, SUPER = 367600, MICRO = 404000;
const TODAY = new Date().toISOString().slice(0, 10);
const ZONES = [['ET', 'America/New_York'], ['CT', 'America/Chicago'], ['PT', 'America/Los_Angeles']];
const CITIES = [['New York', 40.713, -74.006, 'America/New_York'], ['Chicago', 41.878, -87.630, 'America/Chicago'], ['Houston', 29.760, -95.370, 'America/Chicago'], ['Denver', 39.739, -104.990, 'America/Denver'], ['Los Angeles', 34.052, -118.244, 'America/Los_Angeles']];
const NAMES = ['Wolf Moon', 'Snow Moon', 'Worm Moon', 'Pink Moon', 'Flower Moon', 'Strawberry Moon', 'Buck Moon', 'Sturgeon Moon', 'Corn Moon', 'Hunter’s Moon', 'Beaver Moon', 'Cold Moon'];

const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const km = t => Math.round(A.GeoMoon(t).Length() * AU);
const time = (d, tz) => d.toLocaleTimeString('en-US', { timeZone: tz, hour: 'numeric', minute: '2-digit' });
const date = (d, tz = 'America/Chicago') => d.toLocaleDateString('en-US', { timeZone: tz, weekday: 'short', month: 'short', day: 'numeric' });
const dateLong = (d, tz = 'America/Chicago') => d.toLocaleDateString('en-US', { timeZone: tz, weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
const utc = d => d.toISOString().slice(11, 16) + ' UTC';
const pct = x => Math.round(x * 100) + '%';
const compass = az => ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'][Math.round(az / 22.5) % 16];
function moonAt(t, o) { const e = A.Equator(A.Body.Moon, t, o, true, true), h = A.Horizon(t, o, e.ra, e.dec, 'normal'); return { alt: h.altitude, az: h.azimuth } }

// ---------- data ----------
function fullMoons(year) {
  const out = []; let t = new Date(Date.UTC(year, 0, 1));
  for (;;) {
    const f = A.SearchMoonPhase(180, t, 40); if (!f) break; const d = f.date;
    if (d.getUTCFullYear() > year) break;
    out.push(d); t = new Date(d.getTime() + DAY);
  }
  const eq = A.Seasons(year).sep_equinox.date.getTime(), syn = 29.530589 * DAY;
  return out.map((d, i) => {
    const local = new Date(d.toLocaleString('en-US', { timeZone: 'America/Chicago' }));
    let name = NAMES[local.getMonth()];
    if (Math.abs(d - eq) <= syn / 2) name = 'Harvest Moon'; else if (Math.abs(d - syn - eq) <= syn / 2) name = 'Hunter’s Moon';
    const dist = km(d), tags = [];
    if (dist < SUPER) tags.push(['Supermoon', 'hot']); else if (dist > MICRO) tags.push(['Micromoon', '']);
    const prev = out[i - 1]; if (prev) { const pl = new Date(prev.toLocaleString('en-US', { timeZone: 'America/Chicago' })); if (pl.getMonth() === local.getMonth()) tags.push(['Blue Moon', 'hot']) }
    const e = A.SearchLunarEclipse(new Date(d.getTime() - 2 * DAY));
    if (e && Math.abs(e.peak.date - d) < DAY) tags.push([e.kind === 'total' ? 'Total lunar eclipse' : e.kind === 'partial' ? 'Partial lunar eclipse' : 'Penumbral eclipse', e.kind === 'penumbral' ? '' : 'red']);
    return { d, name, dist, tags };
  });
}
function eclipses(year) {
  const lunar = [], solar = [];
  let e = A.SearchLunarEclipse(new Date(Date.UTC(year, 0, 1)));
  while (e.peak.date.getUTCFullYear() === year) { lunar.push(e); e = A.NextLunarEclipse(e.peak) }
  let s = A.SearchGlobalSolarEclipse(new Date(Date.UTC(year, 0, 1)));
  while (s.peak.date.getUTCFullYear() === year) { solar.push(s); s = A.NextGlobalSolarEclipse(s.peak) }
  return { lunar, solar };
}

// ---------- page shell ----------
const pages = [];
function page({ slug, title, desc, h1, dek, body, date: pub = TODAY }) {
  const url = `${BASE}/blog/${slug}`;
  const ld = { '@context': 'https://schema.org', '@type': 'Article', headline: h1 || title, description: desc, datePublished: pub, dateModified: TODAY, url, publisher: { '@type': 'Organization', name: 'Moonward' } };
  const html = `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title><meta name="description" content="${esc(desc)}">
<link rel="canonical" href="${url}">
<meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}"><meta property="og:type" content="article"><meta property="og:url" content="${url}"><meta property="og:image" content="${BASE}/icon-512.png">
<meta name="theme-color" content="#070d18"><link rel="icon" href="../icon-192.png">
<link href="https://fonts.googleapis.com/css2?family=Manrope:wght@400;600;800&display=swap" rel="stylesheet"><link rel="stylesheet" href="blog.css">
<script type="application/ld+json">${JSON.stringify(ld)}</script>
<script data-goatcounter="https://moonward.goatcounter.com/count" async src="https://gc.zgo.at/count.js"></script>
</head><body>
<header class="top"><a class="brand" href="../">Moonward</a><nav><a href="./">Blog</a><a href="../">Open the app</a></nav></header>
<main><article>
<h1>${esc(h1 || title)}</h1>${dek ? `<p class="dek">${esc(dek)}</p>` : ''}
<p class="meta">Updated ${new Date(TODAY + 'T12:00:00Z').toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })} · Times calculated with the Astronomy Engine library</p>
${body}
</article>
<div class="key"><b>See it from where you are.</b> Moonward shows exactly where the moon is in your sky, any time, and points you to it with your phone’s compass. Free, no download.<br><a class="cta" href="../">Open Moonward</a></div>
</main>
<footer>© ${TODAY.slice(0, 4)} Moonward · <a href="./">More moon guides</a></footer>
<script>new MutationObserver(()=>{for(const c of document.querySelectorAll('.stack td:not([data-l])')){let i=0,p=c;while(p=p.previousElementSibling)i++;c.dataset.l=c.closest('table').rows[0].cells[i]?.textContent||''}}).observe(document,{childList:true,subtree:true})</script>
</body></html>`;
  writeFileSync(new URL(`../blog/${slug}`, import.meta.url), html);
  pages.push({ slug, title: h1 || title, desc, url });
}
const tags = t => t.map(([l, c]) => `<span class="tag ${c}">${esc(l)}</span>`).join('');

// ---------- posts ----------
function coldMoon2026() {
  const fm = fullMoons(2026).at(-1), d = fm.d;
  const rows = CITIES.map(([n, lat, lng, tz]) => {
    const o = new A.Observer(lat, lng, 0), dayStart = new Date(d.getTime() - 14 * 36e5);
    const rise = A.SearchRiseSet(A.Body.Moon, o, +1, dayStart, 1), tr = A.SearchHourAngle(A.Body.Moon, o, 0, rise ? rise.date : dayStart);
    const riseAz = rise ? compass(moonAt(rise.date, o).az) : '—', peak = moonAt(tr.time.date, o);
    return `<tr><td>${n}</td><td class="n">${rise ? time(rise.date, tz) + ' (' + riseAz + ')' : '—'}</td><td class="n">${time(tr.time.date, tz)}</td><td class="n">${Math.round(peak.alt)}°</td></tr>`;
  }).join('');
  const year = fullMoons(2026), closest = year.reduce((a, b) => b.dist < a.dist ? b : a);
  page({
    slug: 'cold-moon-supermoon-december-2026.html',
    title: 'Cold Moon Supermoon December 23, 2026: Time and Where to Look',
    desc: `The December 2026 full moon is the closest of the year at ${fm.dist.toLocaleString()} km. Exact times, moonrise by city, and where to look.`,
    h1: 'The December 23, 2026 Cold Moon is the biggest full moon of the year',
    dek: 'When it’s full, when it rises where you live, and why it climbs almost straight overhead.',
    date: '2026-12-05',
    body: `<div class="key">Full moon: <b>${dateLong(d, 'America/Chicago')}</b> at <b>${ZONES.map(([z, tz]) => time(d, tz) + ' ' + z).join(' · ')}</b> (${utc(d)} on ${d.toUTCString().slice(5, 11)}).<br>Distance: <b>${fm.dist.toLocaleString()} km</b>, ${+closest.d === +fm.d ? 'the closest full moon of 2026' : 'one of the closest full moons of 2026'}. ${tags(fm.tags)}</div>
<h2>Why this one is special</h2>
<p>The moon’s orbit is an oval. This full moon happens close to <b>perigee</b>, the near end of that oval, which makes it a supermoon. At ${fm.dist.toLocaleString()} km it looks about <b>${pct(KM_AVG / fm.dist - 1)} wider</b> and <b>${pct((KM_AVG / fm.dist) ** 2 - 1)} brighter</b> than an average full moon. Next to the smallest full moon of 2026, the May 31 micromoon, the difference is close to 14% in size.</p>
<p>December full moons also ride higher than any others. In winter the Sun sits low in the south, and the full moon sits opposite the Sun, so it swings high across the night sky. From the southern US this one passes within a few degrees of straight overhead around midnight.</p>
<h2>Moonrise and highest point by city</h2>
<p>Look <b>east-northeast</b> around sunset on December 23. The moon rises as the Sun sets, climbs all evening, and is highest around midnight.</p>
<table class="stack"><thead><tr><th>City</th><th>Moonrise Dec 23</th><th>Highest</th><th>Peak height</th></tr></thead><tbody>${rows}</tbody></table>
<p class="note">Local times. Peak height is degrees above the horizon (90° is straight overhead).</p>
<h2>How to see it best</h2>
<p><b>Catch it rising.</b> A supermoon looks most dramatic right at moonrise, low behind trees or buildings. That’s the “moon illusion”: your brain exaggerates its size near the horizon.</p>
<p><b>Watch the tides.</b> Supermoons pull slightly higher high tides. If you live on the coast, expect “king tides” for a few days around the 23rd.</p>
<p><b>Photograph it with something in front.</b> A lone moon in a dark sky looks small in photos. A skyline or tree line gives it scale.</p>
<h2>Why it’s called the Cold Moon</h2>
<p>“Cold Moon” is a traditional name for the December full moon, from North American and colonial calendars that the Old Farmer’s Almanac made popular. It marks the long, cold nights at the start of winter. December 23 is two days after the winter solstice, the longest night of the year.</p>`
  });
}

function calendar(year) {
  const list = fullMoons(year);
  const rows = list.map(f => `<tr><td class="n"><b>${date(f.d, 'America/New_York')}</b></td><td>${ZONES.map(([z, tz]) => `<span class="n">${time(f.d, tz)} ${z}</span>`).join(' · ')}</td><td>${esc(f.name)} ${tags(f.tags)}</td></tr>`).join('');
  const supers = list.filter(f => f.dist < SUPER), blue = list.find(f => f.tags.some(t => t[0] === 'Blue Moon'));
  page({
    slug: `full-moon-calendar-${year}.html`,
    title: `Full Moon Calendar ${year}: Dates, Times and Names`,
    desc: `All ${list.length} full moons of ${year} with exact dates and times (ET, CT, PT), traditional names, supermoons and eclipses.`,
    h1: `Full moon calendar ${year}`,
    dek: `Every full moon of ${year}, with exact times and what makes each one special.`,
    body: `<div class="key"><b>${list.length}</b> full moons in ${year}. Supermoons: <b>${supers.map(f => date(f.d, 'America/New_York')).join(', ') || 'none'}</b>.${blue ? ` Blue Moon: <b>${date(blue.d, 'America/New_York')}</b>.` : ' No Blue Moon this year.'}</div>
<table class="stack"><thead><tr><th>Date</th><th>Time</th><th>Name</th></tr></thead><tbody>${rows}</tbody></table>
<p class="note">The date shown is in Eastern Time. A full moon is a single instant, but the moon looks full for about a day on either side.</p>
<h2>What the names mean</h2>
<p>The traditional names come from Native American, early colonial and European calendars, popularized by the Old Farmer’s Almanac. Each one marks something happening in nature that month, like the Strawberry Moon in June or the Hunter’s Moon in October. The <b>Harvest Moon</b> is the full moon closest to the fall equinox, so it can land in September or October.</p>
<h2>Supermoons and micromoons</h2>
<p>A supermoon is a full moon near the moon’s closest approach to Earth. There’s no official cutoff. This calendar counts any full moon closer than ${SUPER.toLocaleString()} km, which gives three or four a year. A micromoon is the opposite, a full moon near the far point of its orbit. <a href="what-is-a-supermoon.html">More on supermoons</a>.</p>`
  });
}

function supermoons(year) {
  const list = fullMoons(year).filter(f => f.dist < SUPER), all = fullMoons(year);
  const closest = all.reduce((a, b) => b.dist < a.dist ? b : a), farthest = all.reduce((a, b) => b.dist > a.dist ? b : a);
  const rows = list.map(f => `<tr><td class="n"><b>${date(f.d, 'America/New_York')}</b></td><td class="n">${time(f.d, 'America/New_York')} ET</td><td class="n">${f.dist.toLocaleString()} km</td><td>${esc(f.name)}${f === closest ? ' <span class="tag hot">Closest of the year</span>' : ''}</td></tr>`).join('');
  page({
    slug: `supermoons-${year}.html`,
    title: `Supermoons ${year}: Dates and the Closest Full Moon of the Year`,
    desc: `${list.length} supermoons in ${year}. The closest full moon is ${date(closest.d, 'America/New_York')} at ${closest.dist.toLocaleString()} km. Full dates and times.`,
    h1: `Supermoons in ${year}`,
    dek: `When the full moon comes closest to Earth this year, and how much bigger it really looks.`,
    body: `<div class="key">Biggest full moon of ${year}: <b>${dateLong(closest.d, 'America/New_York')}</b>, ${closest.dist.toLocaleString()} km away. That’s about <b>${pct(farthest.dist / closest.dist - 1)} wider</b> than the year’s smallest full moon on ${date(farthest.d, 'America/New_York')}.</div>
<table class="stack"><thead><tr><th>Date</th><th>Full</th><th>Distance</th><th>Name</th></tr></thead><tbody>${rows}</tbody></table>
<h2>Can you actually tell the difference?</h2>
<p>Honestly, it’s hard by eye alone. A supermoon is noticeably brighter, which you can feel on a clear night, but its extra size only stands out side by side in photos. Your best chance to be impressed is right at moonrise, when the moon is low and your brain inflates its size.</p>
<p>Supermoons do have one real-world effect: higher tides. When the moon is close and full, the Sun and moon pull together, and coastal high tides run a little higher than usual.</p>
<p><a href="full-moon-calendar-${year}.html">See every full moon of ${year}</a> · <a href="what-is-a-supermoon.html">What is a supermoon?</a></p>`
  });
}

function eclipsePage(year) {
  const { lunar, solar } = eclipses(year);
  const chi = new A.Observer(41.878, -87.630, 0), lax = new A.Observer(34.052, -118.244, 0), nyc = new A.Observer(40.713, -74.006, 0);
  const usVis = t => { const s = [['NYC', nyc], ['Chicago', chi], ['LA', lax]].filter(([, o]) => moonAt(t, o).alt > 0).map(([n]) => n); return s.length ? `Moon is up in ${s.join(', ')}` : 'Not visible from the US (moon below the horizon)' };
  const SOLAR_WHERE = { // path descriptions (geography is not computed here)
    '2027-02-06': 'Annular (“ring of fire”) path across Chile, Argentina and Uruguay, then the Atlantic to West Africa. Partial across most of South America. Not visible from the US.',
    '2027-08-02': 'Total eclipse across southern Spain, Gibraltar, Morocco, Algeria, Tunisia, Libya, Egypt, Sudan, Saudi Arabia, Yemen and Somalia. Near Luxor, Egypt, totality lasts over 6 minutes, among the longest of the century. Partial across Europe, Africa and the Middle East. Not visible from the US.'
  };
  const lr = lunar.map(e => `<tr><td class="n"><b>${date(e.peak.date, 'America/New_York')}</b></td><td>${e.kind[0].toUpperCase() + e.kind.slice(1)}</td><td class="n">${time(e.peak.date, 'America/New_York')} ET</td><td>${usVis(e.peak.date)}</td></tr>`).join('');
  const sr = solar.map(s => { const k = s.peak.date.toISOString().slice(0, 10); return `<tr><td class="n"><b>${date(s.peak.date, 'UTC')}</b></td><td>${s.kind[0].toUpperCase() + s.kind.slice(1)}</td><td class="n">${utc(s.peak.date)}</td><td>${esc(SOLAR_WHERE[k] || '')}</td></tr>` }).join('');
  page({
    slug: `eclipses-${year}.html`,
    title: `Eclipses ${year}: Every Solar and Lunar Eclipse, Dates and Where to See Them`,
    desc: `All ${solar.length} solar and ${lunar.length} lunar eclipses of ${year}, including the August 2 total solar eclipse, with times and visibility.`,
    h1: `Eclipses in ${year}`,
    dek: `${solar.length} solar eclipses and ${lunar.length} lunar eclipses, and which ones you can see from the US.`,
    body: `<h2>Solar eclipses</h2>
<table class="stack"><thead><tr><th>Date</th><th>Type</th><th>Peak</th><th>Where</th></tr></thead><tbody>${sr}</tbody></table>
<p><b>Never look at the Sun without certified eclipse glasses</b>, even during a partial eclipse.</p>
<h2>Lunar eclipses</h2>
<table class="stack"><thead><tr><th>Date</th><th>Type</th><th>Peak</th><th>US visibility</th></tr></thead><tbody>${lr}</tbody></table>
<p>${lunar.every(e => e.kind === 'penumbral') ? `All of ${year}’s lunar eclipses are <b>penumbral</b>. The moon only passes through Earth’s faint outer shadow, so it dims slightly instead of turning red. Most people won’t notice one without looking closely.` : ''} Lunar eclipses are completely safe to watch with your bare eyes.</p>
<h2>Why eclipses come in pairs</h2>
<p>The moon’s orbit is tilted about 5° from Earth’s, so most months the Sun, Earth and moon don’t line up exactly. Twice a year the alignment works out, during an “eclipse season,” and a solar eclipse at new moon often comes about two weeks before or after a lunar eclipse at full moon.</p>`
  });
}

function whatIsSupermoon() {
  page({
    slug: 'what-is-a-supermoon.html',
    title: 'What Is a Supermoon? Size, Brightness and Tides Explained',
    desc: 'A supermoon is a full moon near the moon’s closest point to Earth. How much bigger and brighter it looks, why, and when the next one is.',
    h1: 'What is a supermoon?',
    dek: 'A full moon that happens to be near its closest point to Earth, and what that actually changes.',
    date: '2026-12-05',
    body: `<p>The moon doesn’t orbit Earth in a perfect circle. Its path is slightly oval, so over each month its distance swings between roughly <b>356,500 km</b> at the closest point (<b>perigee</b>) and <b>406,700 km</b> at the farthest (<b>apogee</b>).</p>
<p>A <b>supermoon</b> is a full moon that lands near perigee. Because the full-moon cycle (29.5 days) and the perigee cycle (27.6 days) drift against each other, supermoons cluster: you typically get three or four in a row, then none for most of a year.</p>
<h2>How much bigger does it look?</h2>
<p>Compared with a <b>micromoon</b> (a full moon near apogee), a supermoon looks up to about <b>14% wider</b> and <b>30% brighter</b>. Compared with an average full moon, the difference is smaller, around 7% in size. Brightness is easier to notice than size.</p>
<h2>Where the name comes from</h2>
<p>“Supermoon” isn’t an astronomy term. An astrologer, Richard Nolle, coined it in 1979. Astronomers call it a perigean full moon. Because there’s no official definition, different sources disagree on which full moons count. Moonward counts full moons closer than ${SUPER.toLocaleString()} km.</p>
<h2>Do supermoons affect anything?</h2>
<p>Tides, a little. The moon’s pull grows when it’s closer, and at full moon the Sun lines up with it, so high tides run somewhat higher. These are sometimes called king tides. There’s no good evidence for effects on people, sleep or behavior.</p>
<p><a href="supermoons-2027.html">Supermoons in 2027</a> · <a href="cold-moon-supermoon-december-2026.html">The December 23, 2026 supermoon</a></p>`
  });
}

// ---------- build ----------
coldMoon2026(); calendar(2027); supermoons(2027); eclipsePage(2027); whatIsSupermoon();

const list = pages.map(p => `<a class="card" href="${p.slug}"><b>${esc(p.title)}</b><span>${esc(p.desc)}</span></a>`).join('');
const idx = `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Moon guides: full moons, supermoons and eclipses | Moonward</title><meta name="description" content="Full moon calendars, supermoon dates, eclipse guides and moon basics, calculated precisely for where you are.">
<link rel="canonical" href="${BASE}/blog/"><meta name="theme-color" content="#070d18"><link rel="icon" href="../icon-192.png">
<link href="https://fonts.googleapis.com/css2?family=Manrope:wght@400;600;800&display=swap" rel="stylesheet"><link rel="stylesheet" href="blog.css">
<script data-goatcounter="https://moonward.goatcounter.com/count" async src="https://gc.zgo.at/count.js"></script>
</head><body>
<header class="top"><a class="brand" href="../">Moonward</a><nav><a href="../">Open the app</a></nav></header>
<main><h1>Moon guides</h1><p class="dek">Full moon dates, supermoons, eclipses and how the moon works.</p><div class="cards">${list}</div></main>
<footer>© ${TODAY.slice(0, 4)} Moonward</footer></body></html>`;
writeFileSync(new URL('../blog/index.html', import.meta.url), idx);

const urls = [`${BASE}/`, `${BASE}/blog/`, ...pages.map(p => p.url)];
writeFileSync(new URL('../sitemap.xml', import.meta.url), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map(u => `  <url><loc>${u}</loc><lastmod>${TODAY}</lastmod></url>`).join('\n')}\n</urlset>\n`);
// (robots.txt only works at a domain root, so it's skipped while the site lives at /moonward; submit sitemap.xml in Search Console)
console.log('built', pages.length + 1, 'pages');
