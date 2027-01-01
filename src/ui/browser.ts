/**
 * The script of every page. It is static: the page hands over its texts and limits in
 * a JSON block, so no value is ever interpolated into JavaScript.
 */
export const BROWSER_SCRIPT = String.raw`
const { text, minLength, lang } = JSON.parse(document.getElementById('page-data').textContent);
const note = document.getElementById('note');
const query = new URLSearchParams(location.search);

function show(message, bad = true) {
  note.textContent = message;
  note.classList.toggle('bad', bad);
  note.hidden = !message;
}

class ApiError extends Error {
  constructor(status, body) { super(body?.message); this.status = status; this.code = body?.code; }
}
async function api(path, body) {
  let response;
  try {
    response = await fetch('/api/auth' + path, body === undefined
      ? { credentials: 'same-origin' }
      : { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  } catch { throw new ApiError(0); }
  const data = await response.json().catch(() => null);
  if (!response.ok) throw new ApiError(response.status, data);
  return data;
}
// Server messages are not translated, so only known codes get their own text.
const BY_CODE = {
  INVALID_EMAIL_OR_PASSWORD: text.failCredentials, EMAIL_NOT_VERIFIED: text.verifyNeeded,
  SIGN_UP_NOT_ALLOWED: text.failNotAllowed, SIGN_IN_NOT_ALLOWED: text.failNotAllowed,
  PASSWORD_TOO_SHORT: text.failPasswordShort, PASSWORD_TOO_LONG: text.failPasswordLong,
  INVALID_TOKEN: text.failLink, PASSKEY_RELOGIN_REQUIRED: text.failPasskeyFresh, PASSKEY_ALREADY_EXISTS: text.failPasskeyExists,
};
function explain(error, fallback = text.failGeneric) {
  if (error instanceof ApiError) {
    if (error.status === 0) return text.failOffline;
    if (error.status === 429) return text.failTooMany;
    return BY_CODE[error.code] ?? fallback;
  }
  return fallback;
}

// The signed part of an authorization request that this sign-in belongs to. An expired
// one cannot be resumed, so the visitor then signs in without it.
function authorization() {
  if (!query.has('sig') || Number(query.get('exp')) * 1000 < Date.now()) return {};
  const names = new Set(['sig', 'ba_param', ...query.getAll('ba_param')]);
  return { oauth_query: new URLSearchParams([...query].filter(([name]) => names.has(name))).toString() };
}
// The token of a verification link counts only together with the password. It stays in
// memory and leaves the address bar at once; the rest of the address is still needed.
const verification = location.pathname === '/login' ? query.get('verify') : null;
if (verification) {
  query.delete('verify');
  history.replaceState(null, '', '/login?' + query);
  for (const a of document.querySelectorAll('nav a')) a.search += '&verify=' + encodeURIComponent(verification);
  try {
    const claims = atob(verification.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'));
    document.querySelector('[name=email]').value = JSON.parse(claims).email ?? '';
  } catch { /* The visitor fills the address in. */ }
  show(text.verifyPassword, false);
}
function enter(result) { location.assign(result?.url ?? '/account'); }
function finish(form, message) { form.hidden = true; form.reset(); show(message, false); }

// The reset token stays in memory only and leaves the address bar at once.
let resetToken = '';
if (location.pathname === '/reset-password') {
  resetToken = query.get('token') ?? '';
  history.replaceState(null, '', '/reset-password?lang=' + lang);
  if (!resetToken) { document.querySelector('form').hidden = true; show(text.failLink); }
}
if (query.has('google_error')) show(query.get('error') === 'account_not_linked' ? text.failGoogleUnverified : text.failGoogle);

const passkeys = window.PublicKeyCredential?.parseRequestOptionsFromJSON ? {
  async signIn() {
    const options = await api('/passkey/generate-authenticate-options');
    const credential = await navigator.credentials.get({ publicKey: PublicKeyCredential.parseRequestOptionsFromJSON(options) });
    enter(await api('/passkey/verify-authentication', { response: credential.toJSON(), ...authorization() }));
  },
  async add(name) {
    const options = await api('/passkey/generate-register-options');
    const credential = await navigator.credentials.create({ publicKey: PublicKeyCredential.parseCreationOptionsFromJSON(options) });
    await api('/passkey/verify-registration', { response: credential.toJSON(), ...(name ? { name } : {}) });
    location.reload();
  },
} : null;

const actions = {
  async 'sign-in'(form, fields) {
    enter(await api('/sign-in/email', { email: fields.email, password: fields.password, ...(verification ? { verification } : {}), ...authorization() }));
  },
  async 'sign-up'(form, fields) {
    const result = await api('/sign-up/email', { name: fields.name, email: fields.email, password: fields.password, ...authorization() });
    if (result?.token || result?.url) enter(result); else finish(form, text.verifySent);
  },
  async forgot(form, fields) {
    await api('/request-password-reset', { email: fields.email });
    finish(form, text.forgotDone);
  },
  async reset(form, fields) {
    await api('/reset-password', { token: resetToken, newPassword: fields.password });
    resetToken = '';
    finish(form, text.resetDone);
  },
  async consent(form, fields, choice) {
    const result = await api('/oauth2/consent', { accept: choice === 'allow', ...authorization() });
    location.assign(result.url);
  },
  async google() {
    const result = await api('/sign-in/social', {
      provider: 'google', callbackURL: location.origin + '/account',
      errorCallbackURL: location.origin + '/login?google_error=1&lang=' + lang, ...authorization(),
    });
    location.assign(result.url);
  },
  async 'passkey-sign-in'() {
    if (!passkeys) return show(text.failPasskeyUnsupported);
    await passkeys.signIn();
  },
  async 'passkey-add'(form, fields) {
    if (!passkeys) return show(text.failPasskeyUnsupported);
    try { await passkeys.add(fields.name.trim()); }
    catch (error) { if (error?.name === 'InvalidStateError') return show(text.failPasskeyExists); throw error; }
  },
  async 'passkey-remove'(form, fields) {
    if (!confirm(text.passkeyRemoveConfirm)) return;
    await api('/passkey/delete-passkey', { id: fields.id });
    location.reload();
  },
  async 'sign-out'() {
    await api('/sign-out', {});
    location.assign('/login');
  },
};

document.addEventListener('submit', async event => {
  const form = event.target;
  event.preventDefault();
  show('');
  const fields = Object.fromEntries(new FormData(form));
  if ('repeat' in fields) {
    if (fields.password.length < minLength) return show(text.failPasswordShort);
    if (fields.password !== fields.repeat) return show(text.failMismatch);
  }
  const buttons = document.querySelectorAll('button');
  buttons.forEach(button => { button.disabled = true; });
  try { await actions[form.dataset.action](form, fields, event.submitter?.value); }
  catch (error) { show(explain(error, form.dataset.action.startsWith('passkey') ? text.failPasskey : undefined)); }
  finally { buttons.forEach(button => { button.disabled = false; }); }
});
`;
