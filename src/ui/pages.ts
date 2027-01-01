import { verifyOAuthQueryParams } from "@better-auth/oauth-provider";
import type { IdpAuth } from "../auth.js";
import type { Lang, ResolvedIdpConfig } from "../config.js";
import { BROWSER_SCRIPT } from "./browser.js";
import { html, Markup } from "./html.js";
import { LANG_COOKIE, localize, messagesFor, resolveLang, type Messages } from "./messages.js";
import { stylesheet } from "./theme.js";

const PAGES = ["/", "/login", "/sign-up", "/forgot-password", "/reset-password", "/account", "/consent", "/idp.js", "/idp.css", "/favicon.svg", "/logo.svg"];
export const isPagePath = (path: string) => PAGES.includes(path);

const CSP = "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; connect-src 'self'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'";

interface View {
  config: ResolvedIdpConfig;
  request: Request;
  lang: Lang;
  t: Messages;
  /** Signed authorization request carried between the pages. */
  flow: URLSearchParams;
}

function view(config: ResolvedIdpConfig, request: Request): View {
  const lang = resolveLang(config, request);
  const params = new URL(request.url).searchParams;
  const signed = new Set(["sig", "ba_param", ...params.getAll("ba_param")]);
  return { config, request, lang, t: messagesFor(config, lang), flow: new URLSearchParams([...params].filter(([name]) => signed.has(name))) };
}

function link({ flow, lang }: View, path: string, other = lang): string {
  const params = new URLSearchParams(flow);
  params.set("lang", other);
  return `${path}?${params}`;
}

function page(v: View, title: string, body: Markup, { status = 200, wide = false, canSwitchLanguage = true } = {}): Response {
  const { config, t, lang, request } = v;
  const { brand } = config;
  const path = new URL(request.url).pathname;
  // The script only needs the texts it shows itself.
  const text = Object.fromEntries(Object.entries(t).filter(([key]) => /^(fail|verify)|Done$|Confirm$/.test(key)));
  // "<" cannot appear in the block, so a text can never close the script element.
  const data = JSON.stringify({ lang, minLength: config.login.password.minLength, text }).replace(/</g, "\\u003c");
  const document = html`<!doctype html>
<html lang="${lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title} | ${brand.name}</title>
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="stylesheet" href="/idp.css">
<script type="application/json" id="page-data">${new Markup(data)}</script>
<script type="module" src="/idp.js"></script>
</head>
<body>
<header class="top">
<a class="brand" href="/">${brand.logoSvg ? html`<img src="/logo.svg" alt="${brand.name}">` : brand.name}</a>
${canSwitchLanguage && config.locales.length > 1 && html`<nav class="langs" aria-label="${t.navLanguage}">${config.locales.map(other =>
    html`<a href="${link(v, path, other)}" lang="${other}" ${other === lang && html`aria-current="true"`}>${messagesFor(config, other).language}</a>`)}</nav>`}
</header>
<main ${wide && html`class="wide"`}>${body}</main>
<footer class="bottom">
${brand.legal?.terms && html`<a href="${brand.legal.terms}">${t.terms}</a>`}
${brand.legal?.privacy && html`<a href="${brand.legal.privacy}">${t.privacy}</a>`}
${brand.supportEmail && html`<a href="mailto:${brand.supportEmail}">${t.support}</a>`}
</footer>
</body>
</html>`;
  const headers = new Headers({
    "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "Content-Security-Policy": CSP,
    "X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer",
  });
  if (new URL(request.url).searchParams.get("lang") === lang) headers.append("Set-Cookie", `${LANG_COOKIE}=${lang}; Path=/; Max-Age=31536000; SameSite=Lax; Secure`);
  return new Response(document.toString(), { status, headers });
}

const note = html`<p id="note" class="note" role="alert" hidden></p>`;

function field(label: string, attributes: Markup, hint?: string): Markup {
  return html`<label class="field"><span>${label}</span><input required ${attributes}>${hint && html`<small>${hint}</small>`}</label>`;
}
function newPasswordFields({ t, config }: View, label: string): Markup {
  const attributes = html`type="password" autocomplete="new-password" minlength="${config.login.password.minLength}"`;
  return html`${field(label, html`name="password" ${attributes}`, t.passwordHint)}${field(t.repeatPassword, html`name="repeat" ${attributes}`)}`;
}
function otherMethods({ t, config }: View, google: boolean, passkey: boolean): Markup | false {
  return (google || passkey) && html`<p class="between">${t.or}</p><div class="stack">
${google && html`<form data-action="google"><button class="plain">${t.signInGoogle}</button></form>`}
${passkey && html`<form data-action="passkey-sign-in"><button class="plain">${t.signInPasskey}</button></form>`}</div>`;
}
function notice({ config, lang }: View): Markup | false {
  const text = localize(config.brand.notice, lang);
  return text !== "" && html`<p class="quiet">${text}</p>`;
}

function signIn(v: View, google: boolean): Response {
  const { t, config } = v;
  return page(v, t.signInTitle, html`<section class="panel"><h1>${t.signInTitle}</h1>${notice(v)}${note}
<form data-action="sign-in">
${field(t.email, html`type="email" name="email" autocomplete="username"`)}
${field(t.password, html`type="password" name="password" autocomplete="current-password"`)}
<button>${t.signInSubmit}</button>
</form>
${otherMethods(v, google, config.login.passkeys)}
<div class="links">
${config.login.password.signup && html`<a href="${link(v, "/sign-up")}">${t.signInCreate}</a>`}
<a href="${link(v, "/forgot-password")}">${t.signInForgot}</a>
</div></section>`);
}

function signUp(v: View, google: boolean): Response {
  const { t, config } = v;
  return page(v, t.signUpTitle, html`<section class="panel"><h1>${t.signUpTitle}</h1>${notice(v)}${note}
<form data-action="sign-up">
${field(t.name, html`name="name" autocomplete="name"`)}
${field(t.email, html`type="email" name="email" autocomplete="email"`)}
${newPasswordFields(v, t.password)}
<button>${t.signUpSubmit}</button>
</form>
${otherMethods(v, google && config.login.google.signup, false)}
<div class="links"><a href="${link(v, "/login")}">${t.signUpHaveAccount}</a></div></section>`);
}

function forgot(v: View): Response {
  const { t } = v;
  return page(v, t.forgotTitle, html`<section class="panel"><h1>${t.forgotTitle}</h1><p class="quiet">${t.forgotIntro}</p>${note}
<form data-action="forgot">${field(t.email, html`type="email" name="email" autocomplete="username"`)}<button>${t.forgotSubmit}</button></form>
<div class="links"><a href="${link(v, "/login")}">${t.backToSignIn}</a></div></section>`);
}

function reset(v: View): Response {
  const { t } = v;
  // A language link would lose the token, which is not kept in the address.
  return page(v, t.resetTitle, html`<section class="panel"><h1>${t.resetTitle}</h1>${note}
<form data-action="reset">${newPasswordFields(v, t.newPassword)}<button>${t.resetSubmit}</button></form>
<div class="links"><a href="/login?lang=${v.lang}">${t.backToSignIn}</a></div></section>`, { canSwitchLanguage: false });
}

/** Where the code goes, as shown to the user; null for an unreadable address. An app's own scheme has no host. */
export function returnAddress(uri: string | null): string | null {
  if (!uri || !URL.canParse(uri)) return null;
  const { protocol, host } = new URL(uri);
  return /^https?:$/.test(protocol) ? `${protocol}//${host}` : protocol;
}
/** Host that published a metadata document; null for a registered, opaque client ID. */
export function clientHost(clientId: string): string | null {
  return URL.canParse(clientId) ? new URL(clientId).host || null : null;
}

async function consent(v: View, auth: IdpAuth): Promise<Response> {
  const { t, lang, config, flow, request } = v;
  if (!(await verifyOAuthQueryParams(flow.toString(), (await auth.$context).secret))) return renderError(config, request, 400);
  const clientId = flow.get("client_id") ?? "";
  try { await auth.api.getOAuthClientPublic({ query: { client_id: clientId }, headers: request.headers }); }
  catch { return renderError(config, request, 401); }
  const target = returnAddress(flow.get("redirect_uri"));
  if (!target) return renderError(config, request, 400);
  // Nobody checks the name a client gives itself, so only hosts are shown. The URL
  // parser writes them in punycode, which keeps lookalike letters visible.
  const [before, after] = t.consentIntro.split("{app}");
  const resource = config.resources.find(({ id }) => id === flow.get("resource"));
  const descriptions: Record<string, string> = {
    openid: t.scopeOpenid, profile: t.scopeProfile, email: t.scopeEmail, offline_access: t.scopeOffline,
    ...Object.fromEntries((resource ? [resource] : config.resources).flatMap(({ scopes }) => scopes.map(scope => [scope.id, localize(scope.description, lang)]))),
  };
  const scopes = (flow.get("scope") ?? "").split(" ").filter(Boolean);
  return page(v, t.consentTitle, html`<section class="panel"><h1>${t.consentTitle}</h1>
<p>${before}<strong>${clientHost(clientId) ?? target}</strong>${after}</p>${note}
<dl class="facts"><dt>${t.consentReturn}</dt><dd>${target}</dd>
${flow.get("resource") && html`<dt>${t.consentResource}</dt><dd>${resource?.name ?? flow.get("resource")}</dd>`}</dl>
<h2>${t.consentScopes}</h2>
<ul class="rows">${scopes.map(scope => html`<li><span>${descriptions[scope] ?? scope}</span><code>${scope}</code></li>`)}</ul>
<form data-action="consent" class="pair"><button class="plain" value="deny">${t.consentDeny}</button><button value="allow">${t.consentAllow}</button></form></section>`);
}

async function account(v: View, auth: IdpAuth): Promise<Response> {
  const { t, config, request } = v;
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) return new Response(null, { status: 302, headers: { Location: link(v, "/login"), "Cache-Control": "no-store" } });
  let passkeys: { id: string; name?: string | null }[] | null = null;
  if (config.login.passkeys) {
    // The options are conditional, so the plugin's endpoint is not in the inferred type.
    const api = auth.api as unknown as { listPasskeys(input: { headers: Headers }): Promise<{ id: string; name?: string | null }[]> };
    passkeys = await api.listPasskeys({ headers: request.headers }).catch(() => null);
  }
  const { user } = session;
  return page(v, t.accountTitle, html`<section class="panel"><h1>${t.accountTitle}</h1>${note}
<dl class="facts"><dt>${t.name}</dt><dd>${user.name}</dd><dt>${t.email}</dt><dd>${user.email}</dd><dt>${t.accountId}</dt><dd>${user.id}</dd></dl>
<form data-action="sign-out"><button class="plain">${t.accountSignOut}</button></form></section>
${config.login.passkeys && html`<section class="panel"><h2>${t.passkeysTitle}</h2><p class="quiet">${t.passkeysIntro}</p>
${passkeys === null ? html`<p role="alert">${t.passkeysFailed}</p>` : passkeys.length === 0 ? html`<p>${t.passkeysNone}</p>`
    : html`<ul class="rows">${passkeys.map(item => html`<li><span>${item.name || t.passkeyUnnamed}</span>
<form data-action="passkey-remove"><input type="hidden" name="id" value="${item.id}"><button class="danger">${t.passkeyRemove}</button></form></li>`)}</ul>`}
<form data-action="passkey-add"><label class="field"><span>${t.passkeyName}</span><input name="name" maxlength="64" autocomplete="off"></label>
<button>${t.passkeyAdd}</button></form></section>`}`, { wide: true });
}

export function renderError(config: ResolvedIdpConfig, request: Request, status: 400 | 401 | 404): Response {
  const v = view(config, request);
  const { t } = v;
  const text = { 400: t.errorRequest, 401: t.errorSignedOut, 404: t.errorNotFound }[status];
  return page(v, t.errorTitle, html`<section class="panel"><h1>${t.errorTitle}</h1><p>${text}</p><a href="/login?lang=${v.lang}">${t.backToSignIn}</a></section>`, { status });
}

function asset(body: string, type: string): Response {
  return new Response(body, { headers: { "Content-Type": type, "Cache-Control": "no-cache", "X-Content-Type-Options": "nosniff", "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'" } });
}

function defaultFavicon({ name, colors }: ResolvedIdpConfig["brand"]): string {
  return html`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><circle cx="16" cy="16" r="16" fill="${colors?.accent ?? "#1f5fbf"}"/><text x="16" y="22" text-anchor="middle" font-family="sans-serif" font-size="18" font-weight="700" fill="${colors?.accentText ?? "#ffffff"}">${[...name][0]}</text></svg>`.toString();
}

export async function renderPage(config: ResolvedIdpConfig, request: Request, auth: IdpAuth, google: boolean): Promise<Response> {
  const v = view(config, request);
  const { brand } = config;
  switch (new URL(request.url).pathname) {
    case "/idp.js": return asset(BROWSER_SCRIPT, "text/javascript; charset=utf-8");
    case "/idp.css": return asset(stylesheet(brand), "text/css; charset=utf-8");
    case "/favicon.svg": return asset(brand.faviconSvg ?? defaultFavicon(brand), "image/svg+xml");
    case "/logo.svg": return brand.logoSvg ? asset(brand.logoSvg, "image/svg+xml") : renderError(config, request, 404);
    case "/sign-up": return config.login.password.signup ? signUp(v, google) : renderError(config, request, 404);
    case "/forgot-password": return forgot(v);
    case "/reset-password": return reset(v);
    case "/consent": return consent(v, auth);
    case "/": case "/account": return account(v, auth);
    default: return signIn(v, google);
  }
}
