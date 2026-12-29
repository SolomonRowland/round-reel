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
  if (/offline|failed to fetch|network|load failed/i.test(m)) return 'The account service could not be reached. Check your signal and try again, or carry on without an account.';
  if (/expired|otp|invalid.*token|session.*missing|signed out/i.test(m)) return 'That link or sign in has expired. Ask for a new one and try again.';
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

/** Emails a link that opens Round Reel on a page for choosing a new password. */
export async function sendReset(email, backTo) {
  const sb = await load();
  const r = await sb.auth.resetPasswordForEmail(email, backTo ? { redirectTo: backTo } : undefined);
  if (r.error) throw r.error;
}
/** What the link in that email carries: the keys that let the new password be set. Null for any other address. */
export function readRecovery(hash) {
  const q = new URLSearchParams(String(hash || '').replace(/^#/, ''));
  if (q.get('error_code') || q.get('error')) return /type=recovery|otp_expired|access_denied/.test(String(hash)) ? { expired: true } : null;
  return q.get('type') === 'recovery' && q.get('access_token') ? { access: q.get('access_token'), refresh: q.get('refresh_token') || '' } : null;
}
export async function setNewPassword(keys, password) {
  const sb = await load();
  const s = await sb.auth.setSession({ access_token: keys.access, refresh_token: keys.refresh });
  if (s.error) throw s.error;
  const r = await sb.auth.updateUser({ password });
  if (r.error) throw r.error;
  return person(r.data.user);
}
/** Deletes the signed-in account for good. It needs the small `delete_account` function set up in the account project. */
export async function deleteAccount() {
  const sb = await load();
  const who = await sb.auth.getSession();
  if (who.error || !who.data.session) throw new Error('signed out');
  const r = await sb.rpc('delete_account');
  if (r.error) throw r.error;
  await sb.auth.signOut().catch(() => {});
}
/** Keeps a record on the account of which version of the Terms and Privacy Policy was agreed to, and when. It never holds the app up. */
export async function noteAgreement(version, when) {
  try { const sb = await load(); await sb.auth.updateUser({ data: { agreed_version: version, agreed_at: new Date(when).toISOString() } }); } catch (e) { /* the phone's own record stands */ }
}
