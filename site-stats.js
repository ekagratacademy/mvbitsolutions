/* MVB IT Solutions · website counters (main-page visits and Lucent downloads)
 *
 * ===== EDIT ME =====
 * Paste the same two values you put in the Lucent admin portal's portal/config.js:
 *   url     – your Supabase Project URL, e.g. https://abcdefghijkl.supabase.co
 *   anonKey – the anon / publishable key (never the service_role or sb_secret_ key)
 * While they are empty, the pages simply hide the counters.
 */
const SITE_STATS = { url: 'https://rvvwnoisctecnvfhrwkj.supabase.co', anonKey: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InJ2dndub2lzY3RlY252Zmhyd2tqIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTYzMDM1NzMsImV4cCI6MjExMTg3OTU3M30.M6FsVwtODb_ZCWjyhAycfIfpjJCOG2ltJfNWznkXhZw' };

/* Counting is done by your Supabase database (Lucent admin 2.4.0 schema), so it is the same for everyone:
 *   - a visit to the main page counts once per browser per day;
 *   - a visit to lucent.html counts once per internet address per day;
 *   - a download counts once per browser per Lucent version, when the download really starts;
 *   - each internet address can add at most 30 visits and 10 downloads a day.
 * The only thing kept in this browser is a random ID (no name, no tracking across sites). */
const Stats = (() => {
  const ok = /^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(SITE_STATS.url.replace(/\/+$/, '')) && SITE_STATS.anonKey.length > 20 && !/^sb_secret_/.test(SITE_STATS.anonKey);
  if (!ok) console.warn('MVB counters: paste your Supabase Project URL and anon key into site-stats.js (SITE_STATS) to show visits and downloads.');
  const base = SITE_STATS.url.replace(/\/+$/, '');
  const uuid = () => {
    if (crypto.randomUUID) return crypto.randomUUID();
    const b = crypto.getRandomValues(new Uint8Array(16)); b[6] = (b[6] & 15) | 64; b[8] = (b[8] & 63) | 128;
    const h = [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
    return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
  };
  const store = (k, v) => { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) { return null; } };
  let visitor = store('mvb-visitor');
  if (!/^[0-9a-f-]{36}$/.test(visitor || '')) { visitor = uuid(); store('mvb-visitor', visitor); }
  async function rpc(fn, body) {
    if (!ok) return null;
    try {
      const r = await fetch(`${base}/rest/v1/rpc/${fn}`, { method: 'POST', headers: { apikey: SITE_STATS.anonKey, Authorization: `Bearer ${SITE_STATS.anonKey}`, 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}), cache: 'no-store' });
      if (!r.ok) {
        // say why in the browser's console (F12 › Console), so a setup problem is easy to spot
        let why = ''; try { why = (await r.text()).slice(0, 300); } catch (e) { }
        console.warn(`MVB counters: ${fn} answered ${r.status}. ${r.status === 404 ? 'Run the 2.4.0 schema.sql in Supabase, then NOTIFY pgrst, \'reload schema\';' : r.status === 401 ? 'The anon key in site-stats.js is wrong.' : ''} ${why}`);
        return null;
      }
      return await r.json();
    } catch (e) { console.warn('MVB counters: could not reach Supabase (' + (e && e.message || e) + '). Check the URL in site-stats.js.'); return null; }
  }
  const today = () => new Date().toISOString().slice(0, 10);
  return {
    enabled: ok,
    /** the main page: count this visit (once a day per browser); resolves to the total */
    async visit() {
      if (store('mvb-visit-day') === today()) { const c = await rpc('site_counts'); return c ? c.visits : null; }
      const n = await rpc('site_visit', { p_visitor: visitor });
      if (n != null) store('mvb-visit-day', today());
      return n;
    },
    /** lucent.html: count this visit (once per internet address per day); resolves to the total */
    async lucentVisit() {
      if (store('mvb-lucent-day') === today()) { const c = await rpc('site_counts'); return c ? c.lucentVisits : null; }
      const n = await rpc('site_lucent_visit', { p_visitor: visitor });
      if (n != null) store('mvb-lucent-day', today());
      return n;
    },
    /** totals only: { visits, lucentVisits, downloads } */
    counts: () => rpc('site_counts'),
    /** a Lucent download has started (counted once per browser per version); resolves to the total */
    download: (version) => (/^\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(version) ? rpc('site_download', { p_visitor: visitor, p_version: version }) : Promise.resolve(null)),
    /** show a count in an element: 8-digit tiles (odometer) or a plain number; "––––––––" while unknown, so the
        counter is always on the page */
    show(el, n, plain) {
      if (!el) return;
      const known = n != null && Number.isFinite(Number(n));
      if (plain) { el.textContent = known ? Number(n).toLocaleString('en-IN') : '–'; return; }
      const s = known ? String(Math.max(0, Math.min(99999999, Math.floor(Number(n))))).padStart(8, '0') : '––––––––';
      el.innerHTML = [...s].map((d) => `<span>${d}</span>`).join('');
      el.setAttribute('aria-label', known ? Number(n).toLocaleString('en-IN') : 'not available');
      if (!known && !ok) el.title = 'The counter isn’t connected yet (see site-stats.js)';
    },
    /** 1234 -> "00001234" */
    pad8: (n) => String(Math.max(0, Math.min(99999999, Math.floor(Number(n) || 0)))).padStart(8, '0'),
  };
})();

/* The newest Lucent installer on GitHub Releases (techvknow/lucent): whichever published release has the highest
 * Lucent-Setup-x.y.z.exe. Asked once per browser tab every 10 minutes (GitHub allows 60 questions an hour per address). */
const LucentRelease = (() => {
  const REPO = 'techvknow/lucent';
  const FALLBACK = `https://github.com/${REPO}/releases/latest`;
  const NAME = /^Lucent-Setup-(\d+)\.(\d+)\.(\d+)\.exe$/;
  const cmp = (a, b) => { for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i] - b[i]; return 0; };
  async function latest() {
    try { const c = JSON.parse(sessionStorage.getItem('lucent-latest') || 'null'); if (c && Date.now() - c.at < 600000) return c.v; } catch (e) { }
    try {
      const r = await fetch(`https://api.github.com/repos/${REPO}/releases?per_page=30`, { headers: { Accept: 'application/vnd.github+json' }, cache: 'no-store' });
      if (!r.ok) throw new Error('GitHub answered ' + r.status);
      let best = null;
      for (const rel of await r.json()) {
        if (rel.draft || rel.prerelease) continue;
        for (const a of rel.assets || []) {
          const m = NAME.exec(a.name || ''); if (!m) continue;
          const ver = [+m[1], +m[2], +m[3]];
          if (!/^https:\/\/github\.com\/techvknow\/lucent\/releases\/download\//.test(a.browser_download_url || '')) continue;
          if (!best || cmp(ver, best.ver) > 0) best = { ver, version: ver.join('.'), url: a.browser_download_url, size: a.size || 0, date: rel.published_at || a.updated_at || '', notes: String(rel.body || '').slice(0, 1200) };
        }
      }
      if (!best) throw new Error('no installer found');
      try { sessionStorage.setItem('lucent-latest', JSON.stringify({ at: Date.now(), v: best })); } catch (e) { }
      return best;
    } catch (e) { return { version: '', url: FALLBACK, size: 0, date: '', notes: '', fallback: true }; }
  }
  return { latest, FALLBACK };
})();
