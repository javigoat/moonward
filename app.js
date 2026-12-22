/* Moonward — app logic. Astronomy from astronomy-engine (global `Astronomy`). */
{
const A = Astronomy, R = Math.PI / 180, DAY = 864e5, AU = 149597870.7;
const { sin, cos, tan, atan2, round, abs, max, min } = Math;
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const store = { get(k) { try { return JSON.parse(localStorage.getItem(k)) } catch (e) { return null } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)) } catch (e) {} } };

const PRESETS = [['New York, NY', 40.713, -74.006], ['Los Angeles, CA', 34.052, -118.244], ['Chicago, IL', 41.878, -87.630], ['Denver, CO', 39.739, -104.990], ['Seattle, WA', 47.606, -122.332], ['Miami, FL', 25.762, -80.192], ['Toronto', 43.653, -79.383], ['Mexico City', 19.433, -99.133], ['São Paulo', -23.551, -46.633], ['London', 51.507, -0.128], ['Paris', 48.857, 2.352], ['Madrid', 40.417, -3.704], ['Cairo', 30.044, 31.236], ['Mumbai', 19.076, 72.878], ['Tokyo', 35.676, 139.650], ['Sydney', -33.869, 151.209]];
const S = { name: 'New York, NY', lat: 40.713, lng: -74.006, t: Date.now() };
let playing = false, samples = [], cache = {}, observer = null;

// anonymous, cookie-free usage counts (GoatCounter); silently does nothing if blocked
const track = name => { try { window.goatcounter && window.goatcounter.count && window.goatcounter.count({ path: name, title: name, event: true }) } catch (e) {} };

// ---------- astronomy ----------
function obs() { return observer || (observer = new A.Observer(S.lat, S.lng, 0)) }
function body(t, b) {
  const d = new Date(t), o = obs(), eq = A.Equator(b, d, o, true, true), h = A.Horizon(d, o, eq.ra, eq.dec, 'normal');
  return { alt: h.altitude, az: h.azimuth, ra: eq.ra, dec: eq.dec, dist: eq.dist * AU };
}
function moonNow(t) {
  const d = new Date(t), m = body(t, A.Body.Moon), s = body(t, A.Body.Sun);
  const H = (A.SiderealTime(d) * 15 + S.lng - m.ra * 15) * R, phi = S.lat * R, md = m.dec * R, mr = m.ra * 15 * R, sd = s.dec * R, sr = s.ra * 15 * R;
  m.pa = atan2(sin(H), tan(phi) * cos(md) - sin(md) * cos(H));            // parallactic angle
  const limb = atan2(cos(sd) * sin(sr - mr), sin(sd) * cos(md) - cos(sd) * sin(md) * cos(sr - mr)); // bright-limb position angle
  const il = { f: A.Illumination(A.Body.Moon, d).phase_fraction, phase: A.MoonPhase(d) / 360, limb };
  return { m, s, il };
}
const phaseName = p => p < .02 || p > .98 ? 'New moon' : p < .23 ? 'Waxing crescent' : p < .27 ? 'First quarter' : p < .48 ? 'Waxing gibbous' : p < .52 ? 'Full moon' : p < .73 ? 'Waning gibbous' : p < .77 ? 'Last quarter' : 'Waning crescent';
// cached "next event after t" lookups: recompute only when t leaves the window they're valid for
function nextAfter(key, t, fn) {
  const c = cache[key];
  if (c && t >= c.from && (c.val === null ? t < c.from + DAY : t < c.val)) return c.val;
  const v = fn(t); cache[key] = { from: t, val: v }; return v;
}
const nextFull = t => nextAfter('full', t, x => { const r = A.SearchMoonPhase(180, new Date(x), 40); return r ? r.date.getTime() : null });
const nextNew = t => nextAfter('new', t, x => { const r = A.SearchMoonPhase(0, new Date(x), 40); return r ? r.date.getTime() : null });
// previous phase changes exactly when the next one does, so key the cache on the next one
function prevPhase(key, t, target, next) {
  const c = cache[key]; if (c && c.next === next) return c.val;
  const r = A.SearchMoonPhase(target, new Date(t), -40), v = r ? r.date.getTime() : null;
  cache[key] = { next, val: v }; return v;
}
const nextRise = t => nextAfter('rise', t, x => { const r = A.SearchRiseSet(A.Body.Moon, obs(), +1, new Date(x), 2); return r ? r.date.getTime() : null });
function dayRiseSet(m0) {
  const f = dir => { const r = A.SearchRiseSet(A.Body.Moon, obs(), dir, new Date(m0), 1); return r && r.date.getTime() < m0 + DAY ? r.date.getTime() : null };
  return { rise: f(+1), set: f(-1) };
}

// ---------- formatting ----------
const compass = az => ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'][round(az / 22.5) % 16];
const dirWord = az => ({ N: 'north', NNE: 'north-northeast', NE: 'northeast', ENE: 'east-northeast', E: 'east', ESE: 'east-southeast', SE: 'southeast', SSE: 'south-southeast', S: 'south', SSW: 'south-southwest', SW: 'southwest', WSW: 'west-southwest', W: 'west', WNW: 'west-northwest', NW: 'northwest', NNW: 'north-northwest' })[compass(az)];
const tfmt = t => new Date(t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
const dfmt = t => new Date(t).toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' });
const dOrd = t => { const d = new Date(t), n = d.getDate(), sfx = n % 10 === 1 && n !== 11 ? 'st' : n % 10 === 2 && n !== 12 ? 'nd' : n % 10 === 3 && n !== 13 ? 'rd' : 'th'; return `${d.toLocaleDateString([], { weekday: 'short' })}, ${d.toLocaleDateString([], { month: 'short' })} ${n}${sfx}` };
const midnight = t => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime() };
const heightWord = a => a < 15 ? 'low, near the horizon' : a < 45 ? 'about halfway up' : a < 75 ? 'high up' : 'nearly overhead';

// ---------- drawing ----------
function moonPath(r, f) { const rx = abs(1 - 2 * f) * r, s = f > 0.5 ? 1 : 0; return `M0 ${-r}A${r} ${r} 0 0 1 0 ${r}A${rx.toFixed(2)} ${r} 0 0 ${s} 0 ${-r}Z` }
function moonSVG(r, il, pa, id, dim) {
  const rot = -(il.limb - pa) / R - 90;
  return `<defs><radialGradient id="g${id}" cx="40%" cy="35%" r="75%"><stop offset="0" stop-color="#fffdf5"/><stop offset="1" stop-color="#cfc8b4"/></radialGradient></defs>
  <circle r="${r}" fill="#1c2333" opacity="${dim ? .5 : .92}"/><g transform="rotate(${rot.toFixed(1)})"><path d="${moonPath(r, il.f)}" fill="url(#g${id})" opacity="${dim ? .45 : 1}"/></g>
  <circle r="${r}" fill="none" stroke="#f1ede0" stroke-opacity=".25"/>`;
}
const lerp = (a, b, k) => a.map((v, i) => round(v + (b[i] - v) * k));
function skyCols(sa) {
  const N = [[5, 10, 24], [16, 29, 56]], T = [[43, 58, 107], [240, 162, 122]], D = [[70, 140, 210], [190, 224, 245]], k = x => max(0, min(1, x));
  let top, bot; if (sa < -4) { const q = k((sa + 18) / 14); top = lerp(N[0], T[0], q); bot = lerp(N[1], T[1], q) } else { const q = k((sa + 4) / 14); top = lerp(T[0], D[0], q); bot = lerp(T[1], D[1], q) }
  return [`rgb(${top})`, `rgb(${bot})`, k((-sa - 2) / 12)];
}
const STARS = Array.from({ length: 70 }, (_, i) => [(i * 97.3 % 100) / 100, (i * 53.7 % 61) / 61, (i % 5) / 5]);

// scrubber window: noon → noon next day, so midnight sits exactly in the middle
const SPAN = DAY;
let anchor = null, path = [];
const winStart = () => anchor;
const noonOf = t => { const d = new Date(t); d.setHours(12, 0, 0, 0); if (d.getTime() > t) d.setDate(d.getDate() - 1); return d.getTime() };
function daySamples() {
  const t0 = winStart(); samples = [];
  for (let i = 0; i <= SPAN / 6e5; i++) { const t = t0 + i * 6e5; samples.push({ t, m: body(t, A.Body.Moon), s: body(t, A.Body.Sun) }) }
}
// sky path: one lunar day (~24h50m) that starts and ends at the moon's lowest point (under the horizon),
// so the tiny day-to-day drift of its track lands out of sight instead of showing as a gap up in the sky
let pathWin = null;
function skyPath() {
  const L = 24.84 * 36e5, step = L / 150;
  if (pathWin && S.t >= pathWin[0] && S.t <= pathWin[1]) return path;
  const pts = []; for (let t = S.t - L; t <= S.t + L + 1; t += step) pts.push({ t, b: body(t, A.Body.Moon) });
  let lo = 0; for (let k = 1; k < pts.length / 2; k++) if (pts[k].b.alt < pts[lo].b.alt) lo = k;
  path = pts.slice(lo, lo + 151).map(p => ({ ...p.b, t: p.t })); path.push({ ...path[0], t: path[0].t + L });
  pathWin = [pts[lo].t, pts[lo].t + L]; return path;
}

function drawSky(m, s, il) {
  const svg = $('sky'), W = svg.clientWidth, H = svg.clientHeight; if (!W) return;
  const hy = H * 0.74, X = az => ((az % 360) + 360) % 360 / 360 * W, Y = a => a >= 0 ? hy - a / 90 * (hy - 18) : hy - a / 90 * (H - hy - 28);
  skyG = { W, H, X, Y };
  const [top, bot, night] = skyCols(s.alt);
  let o = `<defs><linearGradient id="sk" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${top}"/><stop offset="1" stop-color="${bot}"/></linearGradient>
  <radialGradient id="glow"><stop offset="0" stop-color="#fff2c8" stop-opacity=".9"/><stop offset="1" stop-color="#ff7a59" stop-opacity="0"/></radialGradient></defs>
  <rect width="${W}" height="${hy}" fill="url(#sk)"/>`;
  if (night > 0) o += STARS.filter(([x, y]) => !(abs(x * W - W / 2) < 34 && y * hy * .9 > hy - 70)).map(([x, y, b]) => `<circle cx="${(x * W).toFixed(1)}" cy="${(y * hy * .9).toFixed(1)}" r="${(0.6 + b).toFixed(1)}" fill="#fff" opacity="${(night * (.35 + b * .5)).toFixed(2)}"/>`).join('');
  [15, 30, 60].forEach(a => { o += `<line x1="0" x2="${W}" y1="${Y(a)}" y2="${Y(a)}" stroke="#fff" stroke-opacity=".08" stroke-dasharray="2 6"/><text x="6" y="${Y(a) - 4}" font-size="11" fill="#fff" fill-opacity=".45">${a}°</text>` });
  let seg = '', pv = null;
  skyPath().forEach(p => {
    const x = X(p.az), y = Y(p.alt);
    if (pv && abs(x - pv.x) > W / 2) {           // crossing north: run the line off one edge and back in the other
      const right = pv.x > x, d = right ? (W - pv.x) + x : pv.x + (W - x), k = d ? (right ? W - pv.x : pv.x) / d : 0, ye = pv.y + (y - pv.y) * k;
      seg += `L${right ? W : 0} ${ye.toFixed(1)}M${right ? 0 : W} ${ye.toFixed(1)}`;
    }
    seg += (pv ? 'L' : 'M') + x.toFixed(1) + ' ' + y.toFixed(1); pv = { x, y };
  });
  if (s.alt > -1) { const sx = X(s.az), sy = Y(max(s.alt, -1)); o += `<circle cx="${sx}" cy="${sy}" r="${W < 520 ? 34 : 48}" fill="url(#glow)"/><circle cx="${sx}" cy="${sy}" r="${W < 520 ? 9 : 12}" fill="#ffd9a0"/>` }
  o += `<rect y="${hy}" width="${W}" height="${H - hy}" fill="#0a1420"/><line x1="0" x2="${W}" y1="${hy}" y2="${hy}" stroke="#7d8fb0" stroke-opacity=".6"/>`;
  o += `<path d="${seg}" fill="none" stroke="#f1ede0" stroke-opacity=".35" stroke-width="1.5" stroke-dasharray="3 5"/>`;
  const dirs = W < 520 ? [['E', 90], ['S', 180], ['W', 270]] : [['N', 0], ['NE', 45], ['E', 90], ['SE', 135], ['S', 180], ['SW', 225], ['W', 270], ['NW', 315]];
  dirs.forEach(([l, a]) => { o += `<text x="${X(a)}" y="${hy + 18}" text-anchor="middle" font-size="12" font-weight="700" fill="#c9d3e6">${l}</text>` });
  { const mh = W < 520 ? 28 : 36, cx = W / 2, sh = hy - mh * .7, sw = W < 520 ? 2.5 : 3;   // little observer, arms up
    const fig = `M${cx} ${hy - mh * .94}V${hy - mh * .38}M${cx} ${hy - mh * .38}L${cx - mh * .17} ${hy - 1}M${cx} ${hy - mh * .38}L${cx + mh * .17} ${hy - 1}M${cx} ${sh}L${cx - mh * .25} ${hy - mh * 1.04}M${cx} ${sh}L${cx + mh * .25} ${hy - mh * 1.04}`;
    const hx = cx, hyy = hy - mh * 1.1, hr = mh * .13;
    o += `<ellipse cx="${cx}" cy="${hy}" rx="${mh * .3}" ry="${mh * .06}" fill="#000" opacity=".35"/>
    <g stroke-linecap="round" stroke-linejoin="round" fill="none">
      <path d="${fig}" stroke="#0b1222" stroke-width="${sw + 3}" stroke-opacity=".85"/><circle cx="${hx}" cy="${hyy}" r="${hr + 1.5}" fill="#0b1222" fill-opacity=".85"/>
      <path d="${fig}" stroke="#f4f1e8" stroke-width="${sw}"/><circle cx="${hx}" cy="${hyy}" r="${hr}" fill="#f4f1e8"/>
      <circle cx="${hx - hr * .3}" cy="${hyy - hr * .3}" r="${hr * .35}" fill="#fff"/>
    </g>`; }
  const r = max(14, min(26, W * .035)), mx = min(max(X(m.az), r + 4), W - r - 4), my = min(Y(m.alt), H - r - 4);
  skyG.mx = mx; skyG.my = my; skyG.r = r; { const gb = $('grab'); gb.style.left = mx + 'px'; gb.style.top = my + 'px' }
  o += `<g transform="translate(${mx.toFixed(1)} ${my.toFixed(1)})" style="cursor:grab">${dragging ? `<circle r="${r + 8}" fill="#f1ede0" opacity=".15"/>` : ''}${moonSVG(r, il, m.pa, 's', m.alt < 0)}</g>`;
  const lbl = `${round(m.alt)}° up`, rt = mx > W - 110, lx = rt ? mx - r - 8 : mx + r + 8;
  if (m.alt >= 0) o += `<text x="${lx}" y="${my + 4}" text-anchor="${rt ? 'end' : 'start'}" font-size="12" font-weight="700" fill="#fff" fill-opacity=".85" paint-order="stroke" stroke="#000" stroke-opacity=".35" stroke-width="3">${lbl}</text>`;
  svg.innerHTML = o;
}

function drawChart() {
  const svg = $('chart'), W = svg.clientWidth, H = svg.clientHeight; if (!W) return;
  const t0 = winStart(), X = t => (t - t0) / SPAN * W, Y = a => H / 2 - a / 90 * (H / 2 - 12);
  const line = k => samples.map((p, i) => (i ? 'L' : 'M') + X(p.t).toFixed(1) + ' ' + Y(p[k].alt).toFixed(1)).join('');
  let o = `<rect width="${W}" height="${H / 2}" fill="#13203a" rx="10"/><line x1="0" x2="${W}" y1="${H / 2}" y2="${H / 2}" stroke="#7d8fb0" stroke-opacity=".6"/>
  <text x="4" y="14" font-size="11" fill="#93a0b8">above horizon</text><text x="4" y="${H / 2 + 14}" font-size="11" fill="#93a0b8">below horizon</text>`;
  const short = W < 480, lab = h => { const c = (12 + h) % 24, n = c % 12 || 12; return c === 0 ? (short ? '12a' : 'Midnight') : short ? n + (c < 12 ? 'a' : 'p') : n + (c < 12 ? ' AM' : ' PM') };
  for (let h = 1; h < 24; h++) { if (h % 3) { const x = X(anchor + h * 36e5); o += `<line x1="${x}" x2="${x}" y1="${H - 22}" y2="${H - 16}" stroke="#93a0b8" stroke-opacity=".5"/>` } }
  [3, 6, 9, 12, 15, 18, 21].forEach(h => { const x = X(anchor + h * 36e5), mid = h === 12, lb = lab(h); o += `<line x1="${x}" x2="${x}" y1="0" y2="${H}" stroke="#fff" stroke-opacity="${mid ? .2 : .07}"${mid ? ' stroke-dasharray="3 3"' : ''}/><text x="${x}" y="${H - 4}" text-anchor="middle" font-size="11" fill="#93a0b8">${lb}</text>` });
  o += `<path d="${line('s')}" fill="none" stroke="#ff7a59" stroke-width="2" stroke-opacity=".85"/><path d="${line('m')}" fill="none" stroke="#f1ede0" stroke-width="2.5"/>`;
  const cx = X(S.t); o += `<line x1="${cx}" x2="${cx}" y1="0" y2="${H}" stroke="#9cc8ff" stroke-width="2"/>`;
  svg.innerHTML = o;
}

// ---------- render ----------
let lastDay = null, cur = null;
function render() {
  const day = midnight(S.t);
  if (anchor === null || S.t < winStart() || S.t > winStart() + SPAN) { anchor = noonOf(S.t); daySamples() }
  if (day !== lastDay) { cache.day = dayRiseSet(day); lastDay = day }
  const { m, s, il } = cur = moonNow(S.t);
  $('bigMoon').innerHTML = moonSVG(90, il, m.pa, 'b', false);
  const isNow = abs(S.t - Date.now()) < 9e4;
  let st;
  if (m.alt >= 0) st = `${isNow ? 'Up now' : 'Up'}, ${round(m.alt)}° high in the ${compass(m.az)}` + (s.alt > 0 ? ' — in daylight' : '');
  else { const nr = nextRise(S.t); st = 'Below the horizon' + (nr ? (midnight(nr) === day ? ` · rises ${tfmt(nr)} in the ${compass(body(nr, A.Body.Moon).az)}` : ` · rises ${new Date(nr).toLocaleDateString([], { weekday: 'short' })} ${tfmt(nr)}, ${compass(body(nr, A.Body.Moon).az)}`) : '') }
  { const pc = round(il.f * 100); $('status').innerHTML = `${esc(phaseName(il.phase))}, ${pc}% ${pc >= 99 ? '<span class="lit">LIT</span>' : 'lit'}`; }
  $('when').innerHTML = `<span class="ws">${esc(st)}</span><span class="wt">${isNow ? 'Right now' : 'At'} <b>${esc(tfmt(S.t))}</b>, <b>${esc(dfmt(S.t))}</b></span>`;
  const nf = nextFull(S.t), nn = nextNew(S.t), pf = prevPhase('pfull', S.t, 180, nf), pn = prevPhase('pnew', S.t, 0, nn), { rise, set } = cache.day;
  const upThen = x => body(x, A.Body.Moon).alt >= 0 ? 'moon up then' : 'moon down then';
  const F = [['Phase', phaseName(il.phase), `${round(il.f * 100)}% illuminated · why?`],
    ['Direction', `${compass(m.az)} · ${round(m.az)}°`, 'compass bearing'],
    ['Height', `${m.alt.toFixed(1)}°`, m.alt < 0 ? 'below horizon' : 'above horizon'],
    ['Distance', `${round(m.dist).toLocaleString()} km`, m.dist < 370000 ? 'close — looks bigger' : m.dist > 400000 ? 'far — looks smaller' : 'about average'],
    ['Moonrise', rise ? tfmt(rise) : '—', rise ? `toward the ${compass(body(rise, A.Body.Moon).az)}` : 'none this day'],
    ['Moonset', set ? tfmt(set) : '—', set ? `toward the ${compass(body(set, A.Body.Moon).az)}` : 'none this day'],
    ['Last full', pf ? dfmt(pf) : '—', pf ? `${tfmt(pf)} · ${upThen(pf)}` : '', pf],
    ['Next full', nf ? dfmt(nf) : '—', nf ? `${tfmt(nf)} · ${upThen(nf)}` : '', nf],
    ['Last new', pn ? dfmt(pn) : '—', pn ? tfmt(pn) : '', pn],
    ['Next new', nn ? dfmt(nn) : '—', nn ? tfmt(nn) : '', nn]];
  $('facts').innerHTML = F.map(([a, b, c, t]) => `<div class="fact${t ? ' jump' : ''}"${t ? ` role="button" tabindex="0" data-t="${+t}" aria-label="Jump to ${esc(a.toLowerCase())}"` : ''}><span>${esc(a)}${t ? ' <em>↗</em>' : ''}</span><b>${esc(b)}</b><small>${esc(c)}</small></div>`).join('');
  renderEvents(pf, nf, nn);
  drawSky(m, s, il); drawChart();
  $('slider').value = round((S.t - winStart()) / 6e4);
  const d = new Date(S.t); $('dateIn').value = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  $('placeName').textContent = S.name;
  if ($('finder').classList.contains('open')) updateFinder();
}
const setT = (t, keep) => { S.t = t; if (!keep) anchor = null; render() };

// ---------- drag the moon along its path ----------
let skyG = null, dragging = false;
const skyEl = $('sky');
function skyPt(e) { const r = skyEl.getBoundingClientRect(), c = e.touches ? e.touches[0] : e; return { x: c.clientX - r.left, y: c.clientY - r.top } }
const onMoon = p => skyG && Math.hypot(p.x - skyG.mx, p.y - skyG.my) < skyG.r + 18;
// Projects the finger onto the path's line segments (not just its sample points), so the moon slides smoothly.
// Where several stretches of path are about equally close, it keeps to the one nearest where it already was.
let dragS = -1, grabOff = { x: 0, y: 0 };
function dragTo(p0) {
  const { W, X, Y } = skyG, p = { x: p0.x + grabOff.x, y: p0.y + grabOff.y }, cand = [];
  let s = 0, dmin = 1e12;
  for (let i = 0; i < path.length - 1; i++) {
    const a = { x: X(path[i].az), y: Y(path[i].alt) }, b = { x: X(path[i + 1].az), y: Y(path[i + 1].alt) };
    const vx = b.x - a.x, vy = b.y - a.y, len = Math.hypot(vx, vy);
    if (abs(vx) > W / 2) continue;                                  // segment that wraps past North: skip
    const u = len ? max(0, min(1, ((p.x - a.x) * vx + (p.y - a.y) * vy) / (len * len))) : 0;
    const d = Math.hypot(a.x + u * vx - p.x, a.y + u * vy - p.y);
    cand.push({ i, d, s: s + u * len, t: path[i].t + u * (path[i + 1].t - path[i].t) }); dmin = min(dmin, d); s += len;
  }
  if (!cand.length) return;
  // slide along the path: only look a short way (in on-screen distance) either side of where the moon already is
  const pool = dragS < 0 ? cand : cand.filter(c => abs(c.s - dragS) < 70);
  if (!pool.length) return;
  const pick = pool.reduce((a, c) => c.d < a.d ? c : a);
  dragS = pick.s; S.t = pick.t; queueRender();
}
let rq = 0; const queueRender = () => { if (!rq) rq = requestAnimationFrame(() => { rq = 0; render() }) };
function startDrag(e) {
  const p = skyPt(e); if (!onMoon(p)) return;
  e.preventDefault(); stop(); dragging = true; skyPath();
  grabOff = { x: skyG.mx - p.x, y: skyG.my - p.y }; dragS = -1; dragTo(p); render();
}
const moveDrag = e => { if (!dragging) return; if (e.cancelable) e.preventDefault(); dragTo(skyPt(e)) };
const endDrag = () => { if (!dragging) return; dragging = false; dragS = -1; render() };
// a fixed, invisible handle sits over the moon with touch-action:none, so the browser never starts scrolling mid-drag
const grab = $('grab');
grab.addEventListener('touchstart', startDrag, { passive: false });
grab.addEventListener('touchmove', moveDrag, { passive: false });
grab.addEventListener('touchend', endDrag); grab.addEventListener('touchcancel', endDrag);
grab.addEventListener('mousedown', startDrag);
addEventListener('mousemove', moveDrag);
addEventListener('mouseup', endDrag);

// ---------- time controls ----------
$('slider').addEventListener('input', e => setT(winStart() + e.target.value * 6e4, true));
const chartFig = $('chartFig');
const sl = $('slider'), THUMB = 30;
const offThumb = x => { const r = sl.getBoundingClientRect(), tx = r.left + THUMB / 2 + (sl.value / sl.max) * (r.width - THUMB); return abs(x - tx) > THUMB };
sl.addEventListener('touchstart', e => { if (offThumb(e.touches[0].clientX)) e.preventDefault() }, { passive: false });
sl.addEventListener('pointerdown', e => { if (e.pointerType !== 'touch' && offThumb(e.clientX)) e.preventDefault() });
sl.addEventListener('mousedown', e => { if (offThumb(e.clientX)) e.preventDefault() });
$('prevDay').onclick = () => setT(S.t - DAY); $('nextDay').onclick = () => setT(S.t + DAY);
$('dateIn').addEventListener('change', e => { const [y, mo, da] = e.target.value.split('-').map(Number); if (!y) return; const d = new Date(S.t); d.setFullYear(y, mo - 1, da); setT(d.getTime()) });
let raf = null; const stop = () => { playing = false; $('playBtn').textContent = '▶ Play'; if (raf) cancelAnimationFrame(raf) };
$('playBtn').onclick = () => { if (!playing) track('play'); if (playing) return stop(); playing = true; $('playBtn').textContent = '❚❚ Pause'; const step = () => { if (!playing) return; setT(S.t + 4 * 6e4, true); raf = requestAnimationFrame(step) }; step() };

const jump = e => { if (e.target.closest('.fact') === $('facts').firstElementChild) return openBasics(); const el = e.target.closest('[data-t]'); if (!el) return; stop(); setT(+el.dataset.t); scrollTo({ top: 0, behavior: 'smooth' }) };
$('facts').addEventListener('click', jump);
$('facts').addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); jump(e) } });


// ---------- special moons ----------
const KM = 384400, SUPER = 367600, MICRO = 404000;
const NAMES = [['Wolf Moon', 'named for wolves heard howling in the hungry depths of winter'], ['Snow Moon', 'February usually brings the heaviest snow in North America'], ['Worm Moon', 'earthworms and their tracks reappear as the ground thaws'], ['Pink Moon', 'named after early-blooming pink wildflowers (moss phlox), not the moon’s color'], ['Flower Moon', 'flowers bloom everywhere in May'], ['Strawberry Moon', 'wild strawberries ripen and get gathered in June'], ['Buck Moon', 'male deer grow new antlers in midsummer'], ['Sturgeon Moon', 'sturgeon were easiest to catch in the Great Lakes this time of year'], ['Corn Moon', 'corn harvest time'], ['Hunter’s Moon', 'time to hunt and store food before winter'], ['Beaver Moon', 'beavers build their winter dams; also when trappers set beaver traps'], ['Cold Moon', 'long, cold nights as winter sets in']];
const pct = x => `${x >= 0 ? '' : '−'}${Math.abs(round(x))}%`;
const geoKm = t => A.GeoMoon(new Date(t)).Length() * AU;
const fullCache = {};
function fullTags(tf) {
  if (fullCache[tf]) return fullCache[tf];
  const d = new Date(tf), tags = [], dist = geoKm(tf), mo = d.getMonth();
  const eq = A.Seasons(d.getFullYear()).sep_equinox.date.getTime(), syn = 29.530589 * DAY;
  let name = NAMES[mo];
  if (abs(tf - eq) <= syn / 2) name = ['Harvest Moon', 'the full moon closest to the fall equinox; it rises soon after sunset several nights in a row, giving farmers extra light'];
  else if (abs(tf - syn - eq) <= syn / 2) name = ['Hunter’s Moon', 'the full moon right after the Harvest Moon; hunters used its light to stock up before winter'];
  tags.push({ k: 'name', label: name[0], why: name[1] });
  if (dist < SUPER) tags.push({ k: 'super', label: 'Supermoon', hot: true, dist });
  else if (dist > MICRO) tags.push({ k: 'micro', label: 'Micromoon', dist });
  const prev = A.SearchMoonPhase(180, new Date(tf - 20 * DAY), -15);
  if (prev && new Date(prev.date).getMonth() === mo && new Date(prev.date).getFullYear() === d.getFullYear()) tags.push({ k: 'blue', label: 'Blue Moon', hot: true });
  const e = A.SearchLunarEclipse(new Date(tf - 2 * DAY));
  if (e && abs(e.peak.date.getTime() - tf) < DAY) tags.push({ k: 'lunar', label: e.kind === 'total' ? 'Total lunar eclipse · Blood Moon' : e.kind === 'partial' ? 'Partial lunar eclipse' : 'Penumbral eclipse', red: e.kind !== 'penumbral', kind: e.kind, peak: e.peak.date.getTime(), up: body(e.peak.date.getTime(), A.Body.Moon).alt > 0 });
  return fullCache[tf] = tags;
}
function newTags(tn) {
  const k = 'n' + tn; if (fullCache[k]) return fullCache[k];
  const d = new Date(tn), tags = [], dist = geoKm(tn);
  if (dist < SUPER) tags.push({ k: 'supernew', label: 'Super new moon', dist });
  const prev = A.SearchMoonPhase(0, new Date(tn - 20 * DAY), -15);
  if (prev && new Date(prev.date).getMonth() === d.getMonth()) tags.push({ k: 'black', label: 'Black Moon', hot: true });
  const g = A.SearchGlobalSolarEclipse(new Date(tn - 2 * DAY));
  if (g && abs(g.peak.date.getTime() - tn) < DAY) {
    const l = A.SearchLocalSolarEclipse(new Date(tn - 2 * DAY), obs());
    const here = l && abs(l.peak.time.date.getTime() - tn) < DAY && l.peak.altitude > 0;
    tags.push({ k: 'solar', label: `${g.kind[0].toUpperCase() + g.kind.slice(1)} solar eclipse`, red: true, kind: g.kind, here, localKind: here ? l.kind : null, peak: g.peak.date.getTime() });
  }
  return fullCache[k] = tags;
}
const INFO = {
  name: t => [t.label, 'Traditional full moon name', `<p>Every full moon has a traditional nickname. Most come from Native American, early colonial and European calendars, and the Old Farmer’s Almanac made them popular. This one is called the ${esc(t.label)}: ${esc(t.why)}.</p><p>The names are cultural. They don’t change how the moon looks.</p>`],
  super: t => ['Supermoon', 'Full moon near its closest approach', `<p>The moon’s orbit is an oval, so its distance from Earth swings between about 356,500 and 406,700 km each month. A <b>supermoon</b> is a full moon that happens near the close end, called <b>perigee</b>.</p><div class="this">This one is <b>${round(t.dist).toLocaleString()} km</b> away. It looks about <b>${pct((KM / t.dist - 1) * 100)}</b> wider and <b>${pct(((KM / t.dist) ** 2 - 1) * 100)}</b> brighter than an average full moon. Next to a micromoon, a supermoon looks about 14% wider and 30% brighter.</div><p>Most people can’t tell the size difference by eye. It looks most impressive near the horizon, right after moonrise. A supermoon also pulls slightly higher “king tides” along the coast.</p><p>There’s no official cutoff. The term came from astrologer Richard Nolle in 1979. Moonward uses about 367,600 km or closer, which gives 3–4 supermoons a year.</p>`],
  micro: t => ['Micromoon', 'Full moon near its farthest point', `<p>The opposite of a supermoon: a full moon near <b>apogee</b>, the far end of the moon’s oval orbit.</p><div class="this">This one is <b>${round(t.dist).toLocaleString()} km</b> away, so it looks about <b>${pct((KM / t.dist - 1) * 100)}</b> wider than an average full moon.</div><p>It’s a little smaller and dimmer, but hard to notice without seeing two photos side by side.</p>`],
  blue: () => ['Blue Moon', 'The second full moon in one calendar month', `<p>The moon’s cycle is 29.5 days, a bit shorter than most months. About every 2.5 years, two full moons fit into the same month, and the second one is called a <b>Blue Moon</b>. That’s where “once in a blue moon” comes from.</p><p>It doesn’t actually look blue. There’s also an older definition: the third full moon in a season that has four.</p>`],
  lunar: t => [t.label, 'Earth’s shadow falls on the moon', `<p>A lunar eclipse can only happen at a full moon, when the Sun, Earth and moon line up and Earth’s shadow falls on the moon.</p><p>${t.kind === 'total' ? 'This one is <b>total</b>. The moon goes fully into Earth’s inner shadow and turns copper-red, which is why people call it a <b>Blood Moon</b>. The red light is sunlight bent through Earth’s atmosphere: every sunrise and sunset on Earth, projected onto the moon.' : t.kind === 'partial' ? 'This one is <b>partial</b>. Part of the moon goes into Earth’s dark inner shadow and looks like a bite taken out of it.' : 'This one is <b>penumbral</b>. The moon only passes through Earth’s faint outer shadow, so it just dims a little. Many people won’t notice it.'}</p><div class="this">Peak: <b>${esc(dfmt(t.peak))}, ${esc(tfmt(t.peak))}</b>. ${t.up ? 'The moon is <b>above your horizon</b> then, so you can watch it.' : 'The moon is <b>below your horizon</b> then, so it won’t be visible from your spot.'}</div><p>Lunar eclipses are completely safe to look at with your bare eyes.</p>`],
  supernew: t => ['Super new moon', 'New moon near its closest approach', `<p>The same idea as a supermoon, but at new moon, so you can’t see it. The moon is dark and sits close to the Sun in the sky.</p><div class="this">Distance: <b>${round(t.dist).toLocaleString()} km</b>.</div><p>What you might notice is the tides. Combined with the new-moon alignment, coastal tides run a bit higher than usual.</p>`],
  black: () => ['Black Moon', 'The second new moon in one calendar month', `<p>The new-moon version of a Blue Moon: two new moons fit into the same month, and the second one gets the nickname. There’s nothing to see, since the moon is dark. Moon-watchers and photographers like it because the nights are extra dark, which is great for stars.</p>`],
  solar: t => [t.label, 'The moon passes in front of the Sun', `<p>A solar eclipse can only happen at a new moon, when the moon lines up exactly between Earth and the Sun. A <b>total</b> eclipse fully covers the Sun. An <b>annular</b> one leaves a “ring of fire.” A <b>partial</b> one takes a bite out of the Sun.</p><div class="this">Peak: <b>${esc(dfmt(t.peak))}, ${esc(tfmt(t.peak))}</b>. ${t.here ? `It <b>is visible from your location</b> (${esc(t.localKind)} for you).` : 'It is <b>not visible from your location</b>. Only part of the world gets to see it.'}</div><p><b>Never look at the Sun without certified eclipse glasses</b>, even during a partial eclipse.</p>`]
};
function chips(list) { return list.map((t, i) => `<button class="chip${t.hot ? ' hot' : ''}${t.red ? ' red' : ''}" data-i="${i}">${esc(t.label)} <span aria-hidden="true">ⓘ</span></button>`).join('') }
let evList = [];
function renderEvents(pf, nf, nn) {
  const near = nf || pf;
  const ft = fullTags(near), nt = nn ? newTags(nn) : [];
  evList = [ft, nt];
  const at = abs(near - S.t) < 6e4;
  let html = `<div class="ev" data-g="0"><span>${at ? 'Full moon' : near > S.t ? 'Next full moon' : 'Last full moon'} · ${esc(dOrd(near))}${at ? '' : ` <button class="jumpBtn" data-jump="${+near}">Jump to it →</button>`}${abs(S.t - Date.now()) > 9e4 ? ' <button class="jumpBtn nowBtn">Now</button>' : ''}</span>${chips(ft)}</div>`;
  if (nt.length) html += `<div class="ev" data-g="1"><span>Next new moon · ${esc(dOrd(nn))} <button class="jumpBtn" data-jump="${+nn}">Jump to it →</button></span>${chips(nt)}</div>`;
  if ($('events').dataset.k !== html) { $('events').innerHTML = html; $('events').dataset.k = html }
}
$('events').addEventListener('click', e => {
  const j = e.target.closest('.jumpBtn'); if (j) { stop(); if (j.classList.contains('nowBtn')) setT(Date.now()); else { track('jump-event'); setT(+j.dataset.jump) } return }
  const b = e.target.closest('.chip'); if (!b) return; track('badge');
  const t = evList[+b.closest('.ev').dataset.g][+b.dataset.i], [title, sub, body] = INFO[t.k](t);
  $('shTitle').textContent = title; $('shSub').textContent = sub; $('shBody').innerHTML = body;
  $('sheet').classList.add('open'); $('sheet').firstElementChild.scrollTop = 0; $('shClose').focus({ preventScroll: true });
});
const closeSheet = () => $('sheet').classList.remove('open');
$('shClose').onclick = closeSheet; $('shX').onclick = closeSheet;
$('sheet').addEventListener('click', e => { if (e.target === $('sheet')) closeSheet() });
addEventListener('keydown', e => { if (e.key === 'Escape') { closeSheet(); $('finder').classList.remove('open') } });


// ---------- moon basics ----------
function openSheet(title, sub, body) {
  $('shTitle').textContent = title; $('shSub').textContent = sub; $('shBody').innerHTML = body;
  $('sheet').classList.add('open'); $('sheet').firstElementChild.scrollTop = 0; $('shClose').focus({ preventScroll: true });
}
const fracOf = p => (1 - cos(2 * Math.PI * p)) / 2;
function looksSVG(p, r) { return `<circle r="${r}" fill="#1c2333"/><g transform="rotate(${p < .5 ? 0 : 180})"><path d="${moonPath(r, fracOf(p))}" fill="#f1ede0"/></g><circle r="${r}" fill="none" stroke="#f1ede0" stroke-opacity=".3"/>` }
const visHint = p => { const rise = (6 + p * 24) % 24, f = h => { const H = round(h) % 24; return H === 0 ? 'midnight' : H === 12 ? 'noon' : H < 12 ? H + ' AM' : (H - 12) + ' PM' }; return `rises around ${f(rise)}, sets around ${f(rise + 12)}` };
function orbitSVG(p) {
  const W = 400, H = 300, cx = 230, cy = 150, r = 92, a = (180 + 360 * p) * R, mx = cx + r * cos(a), my = cy - r * sin(a);
  let o = `<defs><linearGradient id="ray" x1="0" x2="1"><stop offset="0" stop-color="#ffb347" stop-opacity=".9"/><stop offset="1" stop-color="#ffb347" stop-opacity="0"/></linearGradient></defs>`;
  o += `<circle cx="-40" cy="${cy}" r="80" fill="#ffb347"/><text x="10" y="${cy + 4}" font-size="13" font-weight="700" fill="#3a1d00">Sun</text>`;
  [-90, -45, 0, 45, 90].forEach(dy => { o += `<rect x="44" y="${cy + dy - 1}" width="80" height="2" fill="url(#ray)"/>` });
  o += `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="#3a4a6b" stroke-dasharray="3 5"/>`;
  o += `<circle cx="${cx}" cy="${cy}" r="20" fill="#2a6fd6"/><path d="M${cx} ${cy - 20}A20 20 0 0 1 ${cx} ${cy + 20}Z" fill="#0a1a3a" opacity=".7"/><text x="${cx}" y="${cy + 38}" text-anchor="middle" font-size="12" fill="#c9d3e6">Earth (you)</text>`;
  o += `<line x1="${cx}" y1="${cy}" x2="${mx}" y2="${my}" stroke="#9cc8ff" stroke-opacity=".5" stroke-dasharray="2 3"/>`;
  { const mr = 18, f = atan2(cy - my, cx - mx), q = Math.PI / 2, deg = f / R;
    // the moon's own features, rotated so its "face" (gray maria) always points at Earth; orange crater = far side
    o += `<g transform="translate(${mx.toFixed(1)} ${my.toFixed(1)})"><circle r="${mr}" fill="#f1ede0"/>
      <g transform="rotate(${deg.toFixed(1)})"><ellipse cx="6" cy="-5" rx="5" ry="4" fill="#9a9484"/><ellipse cx="9" cy="5" rx="4" ry="3" fill="#9a9484"/><ellipse cx="3" cy="8" rx="3" ry="2.4" fill="#a8a292"/><circle cx="13" cy="-1" r="1.8" fill="#8a8476"/>
      <circle cx="-9" cy="3" r="4" fill="none" stroke="#e07b39" stroke-width="2"/><circle cx="-6" cy="-8" r="1.6" fill="#e07b39"/></g>
      <path d="M0 ${-mr}A${mr} ${mr} 0 0 1 0 ${mr}Z" fill="#050a14" opacity=".74"/><circle r="${mr}" fill="none" stroke="#f1ede0" stroke-opacity=".4"/></g>`;
    const pt = k => `${(mx + mr * cos(f + k)).toFixed(1)} ${(my + mr * sin(f + k)).toFixed(1)}`;
    o += `<path d="M${pt(-q)}A${mr} ${mr} 0 0 1 ${pt(q)}" fill="none" stroke="#4da3ff" stroke-width="4" stroke-linecap="round"/>`;
    const far = { x: mx - 36 * cos(f), y: my - 36 * sin(f) };
    o += `<text x="${far.x.toFixed(1)}" y="${(far.y + 4).toFixed(1)}" text-anchor="middle" font-size="10" fill="#c9d3e6" paint-order="stroke" stroke="#0e1726" stroke-width="4">far side</text>`; }
  o += `<text x="6" y="${H - 8}" font-size="11" fill="#93a0b8">view from above the North Pole</text>`;
  o += `<g font-size="11" fill="#c9d3e6"><rect x="${W - 128}" y="8" width="10" height="10" fill="#f1ede0"/><text x="${W - 113}" y="17">lit by the Sun</text><rect x="${W - 128}" y="27" width="10" height="4" fill="#4da3ff"/><text x="${W - 113}" y="33">side facing Earth</text></g>`;
  return `<svg class="orbit" viewBox="0 0 ${W} ${H}" role="img" aria-label="Diagram of the moon's position around Earth">${o}</svg>`;
}
const PHASES = [[0, 'New moon', 'between Earth and the Sun, lit side faces away. Up all day, lost in the glare.'], [.125, 'Waxing crescent', 'a thin sliver in the west right after sunset.'], [.25, 'First quarter', 'half lit, high in the south at sunset. “Quarter” means a quarter of the way around its orbit.'], [.375, 'Waxing gibbous', 'mostly lit, up in the afternoon and most of the evening.'], [.5, 'Full moon', 'Earth sits between the Sun and the moon. Rises at sunset, up all night, sets at sunrise.'], [.625, 'Waning gibbous', 'rises in mid-evening and lingers into the morning.'], [.75, 'Last quarter', 'the other half is lit. Rises around midnight and is easy to spot in the morning sky.'], [.875, 'Waning crescent', 'a thin sliver in the east just before dawn.']];
function openBasics() {
  const p0 = cur ? cur.il.phase : 0;
  const body = `<p>The moon makes no light of its own. The Sun always lights exactly half of it, the half facing the Sun. As the moon circles Earth every <b>29.5 days</b>, we see different amounts of that lit half. That’s all a phase is.</p>
  <div id="bx">${orbitSVG(p0)}</div>
  <div style="display:grid;grid-template-columns:72px minmax(0,1fr);gap:14px;align-items:center;margin:6px 0">
    <svg viewBox="-36 -36 72 72" width="72" height="72" style="display:block;width:72px;height:72px;overflow:hidden" id="bLook" aria-label="How it looks from Earth">${looksSVG(p0, 32)}</svg>
    <div class="lab" style="text-align:left" id="bLab"></div></div>
  <input type="range" id="bSlide" min="0" max="1000" value="${round(p0 * 1000)}" aria-label="Move the moon through its cycle">
  <p class="note" style="margin-top:0">Drag to move the moon around Earth. It starts at tonight’s moon. The <b>gray spots</b> are the moon’s “face,” which always points at us. The <b>orange crater</b> is on the far side. Watch which of them the Sun lights up.</p>
  <h3>The 8 phases</h3>
  ${PHASES.map(([p, n, d]) => `<div class="ph"><svg viewBox="-22 -22 44 44" width="40" height="40" style="display:block;overflow:hidden">${looksSVG(p, 19)}</svg><div><b>${n}</b><span>${d}</span></div></div>`).join('')}
  <h3>Words that help</h3>
  <p><b>Waxing</b> means growing (new → full). <b>Waning</b> means shrinking (full → new). <b>Gibbous</b> means more than half lit. In the Northern Hemisphere a waxing moon is lit on the right, and a waning moon on the left. It’s flipped in the Southern Hemisphere.</p>
  <h3>Myth check</h3>
  <p><b>“The dark side of the moon”</b> isn’t dark. In the diagram, the <b>lit half</b> (white) always faces the Sun, and the <b>near side</b> (blue edge) always faces Earth, because the moon spins exactly once per trip around us. They’re two different halves. At <b>full moon</b> they line up, so we see it all lit. At <b>new moon</b> they’re opposite: our side is dark and the far side, the so-called “dark side,” is in full sunlight. Drag the slider to New moon to see it.</p>
  <p><b>The moon looks huge near the horizon</b> because of an illusion in your brain. Measure it with your thumb at arm’s length and it’s the same size as when it’s high up.</p>
  <p><b>Earth’s shadow doesn’t cause the phases.</b> That only happens during a lunar eclipse. The moon’s orbit is tilted about 5°, so most full moons pass just above or below the shadow.</p>`;
  openSheet('Moon basics', 'Why the moon changes shape', body);
  const upd = () => { const p = $('bSlide').value / 1000, day = p * 29.53, near = PHASES.reduce((a, b) => abs(((b[0] - p + 1.5) % 1) - .5) < abs(((a[0] - p + 1.5) % 1) - .5) ? b : a);
    $('bx').innerHTML = orbitSVG(p); $('bLook').innerHTML = looksSVG(p, 32);
    $('bLab').innerHTML = `${esc(phaseName(p))}<small>Day ${day.toFixed(1)} of 29.5 · ${round(fracOf(p) * 100)}% lit · ${visHint(p)}</small>`; };
  $('bSlide').addEventListener('input', upd); upd();
}
$('learnBtn').onclick = () => { track('learn'); openBasics() };

// ---------- location ----------
$('preset').innerHTML = '<option value="">Or choose a city…</option>' + PRESETS.map((p, i) => `<option value="${i}">${esc(p[0])}</option>`).join('');
$('placeBtn').onclick = () => $('loc').classList.toggle('open');
function setLoc(name, lat, lng) { Object.assign(S, { name, lat, lng }); observer = null; cache = {}; lastDay = null; anchor = null; pathWin = null; store.set('moonward.loc', { name, lat, lng }); render() }
function locate(fromButton) {
  if (!navigator.geolocation) { $('locNote').textContent = 'Location isn’t available in this browser — pick a city instead.'; return }
  if (fromButton) $('gpsBtn').textContent = 'Locating…';
  navigator.geolocation.getCurrentPosition(p => {
    $('gpsBtn').textContent = '📍 Use my location';
    setLoc('My location', +p.coords.latitude.toFixed(3), +p.coords.longitude.toFixed(3));
    if (fromButton) $('loc').classList.remove('open');
  }, () => {
    $('gpsBtn').textContent = '📍 Use my location';
    $('locNote').textContent = 'Couldn’t get your location (permission off?). Pick a city or enter coordinates.';
    if (fromButton || !store.get('moonward.loc')) $('loc').classList.add('open');
  }, { timeout: 12000, maximumAge: 6e5 });
}
$('gpsBtn').onclick = () => locate(true);
$('preset').addEventListener('change', e => { const p = PRESETS[e.target.value]; if (p) { setLoc(p[0], p[1], p[2]); $('latIn').value = p[1]; $('lngIn').value = p[2] } });
$('applyLoc').onclick = () => { const la = parseFloat($('latIn').value), lo = parseFloat($('lngIn').value); if (abs(la) <= 90 && abs(lo) <= 180) setLoc(`${la.toFixed(2)}, ${lo.toFixed(2)}`, la, lo); else toast('Enter a valid latitude and longitude') };

// ---------- finder (compass) ----------
// Works out where the phone is POINTING from its full 3D orientation, not just a raw compass number:
//  - held flat-ish, the top edge is the pointer; tilted up toward the sky, the back (camera side) is.
//    For a phone tilted straight up, both aim the same compass direction, so switching between them is seamless.
//  - iPhone only gives a trustworthy compass number while the phone is fairly flat, so we learn the
//    north offset then and let the gyroscope carry it while you raise the phone (no 90° flips mid-tilt).
let heading = null, pitch = null, listening = false, iosOffset = null, calibrated = false, raw = null;
// which way iPhone's alpha turns relative to the compass, learned from turns made while flat (+1 = counterclockwise, per spec)
let aSign = 1, aVote = 0, prevFlat = null;
const isAbs = 'ondeviceorientationabsolute' in window;
function pointing(alphaAbs, b, g) {
  const a = alphaAbs * R, cA = cos(a), sA = sin(a), cB = cos(b * R), sB = sin(b * R), cG = cos(g * R), sG = sin(g * R);
  const top = [-sA * cB, cA * cB, sB];                                                     // device top edge (E, N, Up)
  const back = [-(cA * sG + sA * sB * cG), -(sA * sG - cA * sB * cG), -cB * cG];          // out of the camera side
  // top edge while the phone is flat-ish; once it's raised past ~60° (including leaning back past upright to aim high)
  // the camera side is the pointer. Using the top edge past upright pointed it backward, 180° off.
  const useBack = cB < 0.5, v = useBack ? back : top;
  return { az: (atan2(v[0], v[1]) / R + 360) % 360, alt: Math.asin(max(-1, min(1, v[2]))) / R, cam: useBack };
}
function onOrient(e) {
  if (e.alpha == null || e.beta == null || e.gamma == null) return;
  let alphaAbs;
  if (e.webkitCompassHeading != null) {                       // iPhone
    const flatish = abs(e.beta) < 40 && abs(e.gamma) < 40, w = e.webkitCompassHeading;
    if (flatish && prevFlat) {
      const dA = ((e.alpha - prevFlat.a + 540) % 360) - 180, dW = ((w - prevFlat.w + 540) % 360) - 180;
      if (abs(dA) > 1 && abs(dW) > 1 && abs(dA) < 60) { aVote = max(-20, min(20, aVote + (dA * dW < 0 ? 1 : -1))); const ns = aVote >= 0 ? 1 : -1; if (ns !== aSign) { aSign = ns; iosOffset = null } }
    }
    prevFlat = flatish ? { a: e.alpha, w } : null;
    const off = ((360 - w) - aSign * e.alpha + 720) % 360;
    if (flatish && e.webkitCompassAccuracy !== -1) {        // learn / refresh the offset while it's reliable (smoothed)
      if (iosOffset === null) iosOffset = off;
      else { const d = ((off - iosOffset + 540) % 360) - 180; iosOffset = (iosOffset + d * 0.15 + 360) % 360 }
      calibrated = true;
    } else if (iosOffset === null) iosOffset = off;            // best guess until it's been held flat once
    alphaAbs = aSign * e.alpha + iosOffset;
    raw = { w: round(w), a: round(e.alpha), b: round(e.beta), g: round(e.gamma) };
  } else if (e.absolute || isAbs) { alphaAbs = e.alpha; calibrated = true }   // Android: alpha is already true heading
  else return;
  const p = pointing(alphaAbs, e.beta, e.gamma);
  heading = heading === null ? p.az : (heading + ((((p.az - heading + 540) % 360) - 180) * 0.3) + 360) % 360;  // smooth jitter
  pitch = !p.cam ? null : pitch === null ? p.alt : pitch + (p.alt - pitch) * 0.3;   // aim height only when aiming the camera
  updateFinder();
}
function updateFinder() {
  const { m, s } = cur;
  const up = m.alt >= 0, where = `${dirWord(m.az)} (${round(m.az)}°)`;
  if (heading == null) {
    $('arrow').style.transform = `rotate(${m.az}deg)`;
    $('fTitle').textContent = `Face ${where}`;
    $('fSub').textContent = up ? `Then look ${heightWord(m.alt)} — ${round(m.alt)}° above the horizon.` : `It's below the horizon right now. ${nextRise(S.t) ? 'Rises ' + tfmt(nextRise(S.t)) + '.' : ''}`;
    return;
  }
  const diff = ((m.az - heading + 540) % 360) - 180;
  $('arrow').style.transform = `rotate(${diff}deg)`;
  $('fDbg').textContent = `Phone facing ${round(heading)}° ${compass(heading)}${pitch !== null ? ` · aimed ${round(pitch)}° up` : ''}${calibrated ? '' : ' · not calibrated yet'}`;
  const cal = calibrated ? '' : ' Hold the phone flat for a second to calibrate.';
  if (abs(diff) < 12) {
    const dAlt = m.alt - pitch;
    $('fTitle').textContent = !up ? 'It’s below the horizon that way' : pitch === null ? 'It’s in front of you' : abs(dAlt) < 10 ? 'You’re pointing right at it' : dAlt > 0 ? `Tilt up ${round(dAlt)}°` : `Tilt down ${round(-dAlt)}°`;
    $('fSub').textContent = (up ? `It’s ${heightWord(m.alt)}, ${round(m.alt)}° up.${s.alt > 0 ? ' In daylight it can look faint.' : ''}` : (nextRise(S.t) ? `It rises at ${tfmt(nextRise(S.t))}.` : '')) + cal;
  } else {
    $('fTitle').textContent = `Turn ${diff > 0 ? 'right' : 'left'} ${round(abs(diff))}°`;
    $('fSub').textContent = `The moon is to the ${where}.` + cal;
  }
}
$('findBtn').onclick = () => { track('find-it'); stop(); setT(Date.now()); heading = null; pitch = null; $('fDbg').textContent = ''; $('finder').classList.add('open'); $('fStart').style.display = listening ? 'none' : ''; updateFinder() };
$('fClose').onclick = () => { $('finder').classList.remove('open') };
$('fStart').onclick = async () => {
  try {
    if (typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function') {
      if (await DeviceOrientationEvent.requestPermission() !== 'granted') { toast('Compass permission was denied'); return }
    }
    if (!listening) { window.addEventListener(isAbs ? 'deviceorientationabsolute' : 'deviceorientation', onOrient); listening = true }
    $('fStart').style.display = 'none';
    setTimeout(() => { if (heading == null) toast('No compass found on this device') }, 2500);
  } catch (e) { toast('Compass isn’t available here') }
};

// ---------- hidden: tap the Moonward name 5 times to stop counting this device ----------
// Uses GoatCounter's own opt-out flag (the same one #toggle-goatcounter sets), so visits and button taps are both skipped.
{ let taps = 0, tt;
  document.querySelector('.brand').addEventListener('click', () => {
    taps++; clearTimeout(tt); tt = setTimeout(() => taps = 0, 2500);
    if (taps < 5) return; taps = 0;
    try {
      const off = localStorage.getItem('skipgc') === 't';
      if (off) localStorage.removeItem('skipgc'); else localStorage.setItem('skipgc', 't');
      toast(off ? 'This device is counted again' : 'Got it, this device won’t be counted');
    } catch (e) { toast('Couldn’t change that on this browser') }
  });
}

// ---------- share / install / misc ----------
let toastT; function toast(msg) { const el = $('toast'); el.textContent = msg; el.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove('show'), 2200) }
$('shareBtn').onclick = async () => { track('share');
  const { m, il } = cur, nf = nextFull(Date.now());
  const text = `${phaseName(il.phase)}, ${round(il.f * 100)}% lit — ${m.alt >= 0 ? `${round(m.alt)}° up in the ${compass(m.az)}` : 'below the horizon'} at ${tfmt(S.t)}.${nf ? ` Next full moon ${dfmt(nf)}.` : ''} 🌙 via Moonward`;
  const url = location.origin + location.pathname;
  try { if (navigator.share) { await navigator.share({ title: 'Moonward', text, url }); return } } catch (e) { if (e.name === 'AbortError') return }
  try { await navigator.clipboard.writeText(text + ' ' + url); toast('Copied to clipboard') } catch (e) { toast('Couldn’t share from this browser') }
};
let deferred = null;
const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent);
function showBanner(text, btn) { if (standalone || store.get('moonward.noInstall')) return; $('installText').textContent = text; $('installBtn').style.display = btn ? '' : 'none'; $('installBanner').classList.add('show') }
window.addEventListener('appinstalled', () => track('installed'));
if (standalone) track('opened-installed');
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferred = e; showBanner('Add Moonward to your home screen.', true) });
$('installBtn').onclick = async () => { if (!deferred) return; deferred.prompt(); await deferred.userChoice; deferred = null; $('installBanner').classList.remove('show') };
$('installX').onclick = () => { store.set('moonward.noInstall', true); $('installBanner').classList.remove('show') };
if (isIOS) showBanner('To install: tap Safari’s Share button ⬆︎ (in Safari’s toolbar, not in the app), then “Add to Home Screen”.', false);
if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(() => {});

new ResizeObserver(() => cur && render()).observe($('skyFig'));
setInterval(() => { if (!playing && abs(S.t - Date.now()) < 12e4) setT(Date.now(), true) }, 6e4);

// ---------- start ----------
const saved = store.get('moonward.loc');
if (saved && isFinite(saved.lat) && isFinite(saved.lng)) Object.assign(S, { name: String(saved.name || 'Saved place'), lat: +saved.lat, lng: +saved.lng });
render();
if (!saved || saved.name === 'My location') locate(false);
}
