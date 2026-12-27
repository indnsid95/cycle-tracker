/* Saves one private file in the person's own Google Drive app folder. The app only ever asks for that folder. */
(() => {
'use strict';
const SCOPE = 'https://www.googleapis.com/auth/drive.appdata', NAME = 'cycle-data.json', API = 'https://www.googleapis.com/';
const native = window.Native, site = () => (window.CYCLE_CONFIG || {}).siteUrl || '';
const id = () => (window.CYCLE_CONFIG || {}).googleClientId || '';
const get = (s, k) => { try { return s.getItem(k); } catch { return null; } }, set = (s, k, v) => { try { v == null ? s.removeItem(k) : s.setItem(k, v); } catch {} };
const home = () => native ? site() + 'android.html' : location.origin + location.pathname.replace(/index\.html$/, '');
let message = '';
/* coming back from Google's sign-in page */
if (/access_token=|error=/.test(location.hash) && /state=/.test(location.hash)) {
  const p = new URLSearchParams(location.hash.slice(1)), want = get(localStorage, 'cycle-state');
  history.replaceState(null, '', location.pathname); set(localStorage, 'cycle-state', null);
  if (!want || p.get('state') !== want) message = 'Google sign-in could not be confirmed. Please try again.';
  else if (p.get('error')) message = p.get('error') === 'access_denied' ? 'Google sign-in was cancelled.' : 'Google sign-in did not finish. Please try again.';
  else if (!(p.get('scope') || '').split(' ').includes(SCOPE)) message = 'Google signed you in, but saving was not allowed. Try again and tick the permission box.';
  else { set(sessionStorage, 'cycle-token', JSON.stringify({ a: p.get('access_token'), x: Date.now() + (+p.get('expires_in') - 90) * 1000 })); set(localStorage, 'cycle-google', '1'); }
}
const token = () => { try { const t = JSON.parse(get(sessionStorage, 'cycle-token')); return t && t.x > Date.now() ? t.a : null; } catch { return null; } };
async function call(path, o = {}) {
  const t = token(); if (!t) throw Object.assign(new Error('signin'), { signin: true });
  const r = await fetch(API + path, { ...o, headers: { ...o.headers, Authorization: 'Bearer ' + t } });
  if (r.status === 401) { set(sessionStorage, 'cycle-token', null); throw Object.assign(new Error('signin'), { signin: true }); }
  if (!r.ok) throw new Error('Google answered ' + r.status);
  return r;
}
const files = async () => (await (await call(`drive/v3/files?spaces=appDataFolder&orderBy=createdTime&fields=files(id)&q=${encodeURIComponent(`name='${NAME}'`)}`)).json()).files || [];
window.Google = {
  ready: () => !!id() && (!native || /^https:\/\/.+\/$/.test(site())), linked: () => get(localStorage, 'cycle-google') === '1', active: () => !!token(), take: () => { const m = message; message = ''; return m; },
  signIn() {
    const state = [...crypto.getRandomValues(new Uint8Array(16))].map(b => b.toString(16).padStart(2, '0')).join('');
    set(localStorage, 'cycle-state', state);
    const u = 'https://accounts.google.com/o/oauth2/v2/auth?' + new URLSearchParams({ client_id: id(), redirect_uri: home(), response_type: 'token', scope: SCOPE, state, include_granted_scopes: 'true' });
    native ? native.browse(u) : location.assign(u);
  },
  /* read, combine with what is on this phone, write back */
  async sync(getLocal, setLocal) {
    const f = await files(); let m = getLocal();
    for (const x of f) { let r; try { r = await (await call(`drive/v3/files/${x.id}?alt=media`)).json(); } catch (e) { if (e instanceof SyntaxError) continue; throw e; } m = Engine.merge(getLocal(), Engine.merge(m, r)); }
    setLocal(m); const body = JSON.stringify(getLocal());
    if (f.length) await call(`upload/drive/v3/files/${f[0].id}?uploadType=media`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body });
    else {
      const b = 'cycle' + Date.now();
      await call('upload/drive/v3/files?uploadType=multipart', { method: 'POST', headers: { 'Content-Type': 'multipart/related; boundary=' + b }, body: `--${b}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify({ name: NAME, parents: ['appDataFolder'] })}\r\n--${b}\r\nContent-Type: application/json\r\n\r\n${body}\r\n--${b}--` });
    }
    for (const x of f.slice(1)) await call('drive/v3/files/' + x.id, { method: 'DELETE' });
  },
  async erase() { for (const x of await files()) await call('drive/v3/files/' + x.id, { method: 'DELETE' }); },
  signOut() { set(sessionStorage, 'cycle-token', null); set(localStorage, 'cycle-google', null); }
};
})();
