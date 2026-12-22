// Sign in with Supabase: full name, email and password. Nothing here runs until an account
// project is set in config.js, and the Supabase library is only loaded then.
import { CLOUD } from './config.js';

const cfg = (typeof window !== 'undefined' && window.RR_CLOUD) || CLOUD; // tests point this at a stand-in
export const cloudOn = () => !!(cfg.url && cfg.key);

let client = null, loading = null;
function load() {
  if (client) return Promise.resolve(client);
  if (!loading) loading = new Promise((ok, no) => {
    const done = () => { client = window.supabase.createClient(cfg.url, cfg.key, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false, storageKey: 'round-reel-auth' } }); ok(client); };
    if (window.supabase) return done();
    const s = document.createElement('script'); s.src = 'vendor/supabase.js'; s.onload = done;
    s.onerror = () => { loading = null; no(new Error('offline')); };
    document.head.appendChild(s);
  });
  return loading;
}

/** Plain words for the errors people actually hit. */
export function explain(e) {
  const m = String((e && (e.message || e.error_description || e.msg)) || e || '');
  if (/already registered|user_already_exists/i.test(m)) return 'That email already has an account. Sign in instead.';
  if (/invalid login|invalid_credentials/i.test(m)) return 'That email and password do not match an account.';
  if (/email not confirmed/i.test(m)) return 'This account is waiting for its email to be confirmed.';
  if (/password/i.test(m) && /short|least|weak/i.test(m)) return 'Choose a longer password, at least 8 characters.';
  if (/rate limit|too many/i.test(m)) return 'Too many tries. Wait a minute and try again.';
  if (/offline|failed to fetch|network|load failed/i.test(m)) return 'There is no connection. Sign in needs a signal, just this once.';
  return m || 'That did not work. Try again.';
}
const person = (u) => (u ? { id: u.id, email: u.email || '', name: (u.user_metadata && (u.user_metadata.name || u.user_metadata.full_name)) || '' } : null);

export async function signUp(name, email, password) {
  const sb = await load();
  const r = await sb.auth.signUp({ email, password, options: { data: { name, full_name: name } } });
  if (r.error) throw r.error;
  if (!r.data.session) throw new Error('email not confirmed');
  return person(r.data.user);
}
export async function signIn(email, password) {
  const sb = await load();
  const r = await sb.auth.signInWithPassword({ email, password });
  if (r.error) throw r.error;
  return person(r.data.user);
}
export async function signOut() { try { const sb = await load(); await sb.auth.signOut(); } catch (e) { /* signed out on this phone either way */ } }
