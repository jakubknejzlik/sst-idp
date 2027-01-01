import type { BetterAuthOptions, BetterAuthPlugin } from "better-auth";

export const LANGS = ["en", "cs"] as const;
export type Lang = (typeof LANGS)[number];
/** One text for every language, or one per language. */
export type LocalizedText = string | Partial<Record<Lang, string>>;

export interface ThemeColors {
  background: string;
  surface: string;
  text: string;
  muted: string;
  border: string;
  accent: string;
  accentText: string;
  danger: string;
}

export interface BrandConfig {
  name: string;
  /** Inline SVG served from the identity provider's own origin. */
  logoSvg?: string;
  faviconSvg?: string;
  colors?: Partial<ThemeColors>;
  /** Used when the visitor's system prefers a dark theme. Omit for a light-only UI. */
  darkColors?: Partial<ThemeColors>;
  /** Corner radius in pixels. */
  radius?: number;
  /** CSS font-family list. Only fonts installed on the visitor's device are available. */
  fontFamily?: string;
  supportEmail?: string;
  legal?: { terms?: string; privacy?: string };
  /** Short note on the sign-in and sign-up pages, for example on a test instance. */
  notice?: LocalizedText;
}

export interface ScopeConfig {
  id: string;
  /** Shown on the consent screen. */
  description: LocalizedText;
  /**
   * Requested when a client omits `scope`, and advertised in discovery. Set to
   * false for destructive scopes, which a client must then ask for by name.
   * @default true
   */
  default?: boolean;
}

export interface ResourceConfig {
  /** Audience of the access token. An HTTPS URL for the first resource (RFC 9728). */
  id: string;
  name?: string;
  scopes: ScopeConfig[];
  accessTokenTtlSeconds?: number;
}

export type SigningAlgorithm = "EdDSA" | "ES256" | "RS256";

export interface IdpConfig {
  brand: BrandConfig;
  /** The first locale is the fallback. @default ["en"] */
  locales?: Lang[];
  messages?: Partial<Record<Lang, Record<string, string>>>;
  /**
   * Who may have an account. `public` lets anyone with a verified e-mail in.
   * `allowlist` admits the addresses in the ALLOWED_EMAILS secret and the domains here.
   */
  access: { mode: "public" } | { mode: "allowlist"; domains?: string[] };
  login?: {
    password?: {
      /** @default true */
      signup?: boolean;
      /** @default 12 */
      minLength?: number;
      /** May be turned off only together with an allowlist. @default true */
      requireVerifiedEmail?: boolean;
    };
    /** Active once GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET are set too. */
    google?: { enabled: boolean; /** @default true */ signup?: boolean };
    /** @default true */
    passkeys?: boolean;
  };
  /** Sender, for example `Example ID <no-reply@example.com>`. */
  email?: { from: string };
  /**
   * Protected resources. The first one is linked to every dynamically registered
   * client; a client gets another one only by naming it during registration.
   */
  resources: [ResourceConfig, ...ResourceConfig[]];
  tokens?: {
    /** @default "EdDSA" */
    signingAlgorithm?: SigningAlgorithm;
    /** @default 600 */
    accessTokenTtlSeconds?: number;
  };
  clients?: {
    /** RFC 7591 registration without authentication. @default true */
    dynamicRegistration?: boolean;
    /** Client ID Metadata Documents. @default true */
    metadataDocuments?: boolean;
    /** Domains whose metadata documents are never fetched, such as your own. */
    refusedMetadataDomains?: string[];
  };
  extensions?: {
    /** Appended after the built-in plugins. */
    plugins?: BetterAuthPlugin[];
    /** Runs before the built-in routes. Return undefined to pass the request on. */
    routes?: (request: Request, env: Record<string, unknown>) => Promise<Response | undefined> | Response | undefined;
    /** Last-resort change of the final Better Auth options. It can undo built-in safeguards. */
    betterAuth?: (options: BetterAuthOptions) => BetterAuthOptions;
  };
}

export interface ResolvedIdpConfig extends Omit<IdpConfig, "locales" | "login" | "tokens" | "clients"> {
  locales: Lang[];
  login: {
    password: { signup: boolean; minLength: number; requireVerifiedEmail: boolean };
    google: { enabled: boolean; signup: boolean };
    passkeys: boolean;
  };
  tokens: { signingAlgorithm: SigningAlgorithm; accessTokenTtlSeconds: number };
  clients: { dynamicRegistration: boolean; metadataDocuments: boolean; refusedMetadataDomains: string[] };
}

export const IDENTITY_SCOPES = ["openid", "profile", "email", "offline_access"];

const KNOWN_KEYS: Record<string, readonly string[]> = {
  "": ["brand", "locales", "messages", "access", "login", "email", "resources", "tokens", "clients", "extensions"],
  brand: ["name", "logoSvg", "faviconSvg", "colors", "darkColors", "radius", "fontFamily", "supportEmail", "legal", "notice"],
  access: ["mode", "domains"],
  login: ["password", "google", "passkeys"],
  "login.password": ["signup", "minLength", "requireVerifiedEmail"],
  "login.google": ["enabled", "signup"],
  email: ["from"],
  tokens: ["signingAlgorithm", "accessTokenTtlSeconds"],
  clients: ["dynamicRegistration", "metadataDocuments", "refusedMetadataDomains"],
  extensions: ["plugins", "routes", "betterAuth"],
};
const COLOR_KEYS: (keyof ThemeColors)[] = ["background", "surface", "text", "muted", "border", "accent", "accentText", "danger"];
// These values end up in a stylesheet, so nothing may close a declaration.
const COLOR = /^(#[0-9a-f]{3,8}|[a-z]+|(?:rgb|hsl|oklch|oklab)\([0-9a-z%.,/ -]+\))$/i;
const FONT = /^[\w\s"',-]+$/;
const DOMAIN = /^(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z][a-z0-9-]*[a-z0-9]$/;
const SENDER = /^([^<>\r\n]+?)\s*<([^<>\s@]+@[^<>\s@]+)>$/;

export function parseSender(sender: string): { name: string; email: string } {
  const match = SENDER.exec(sender);
  if (!match) throw new Error('sst-idp: email.from must look like "Example ID <no-reply@example.com>"');
  return { name: match[1], email: match[2] };
}

function isHttpsUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password && !url.hash && !url.search;
  } catch { return false; }
}

/** Validates the configuration and fills in the defaults. Throws on anything unknown or unsafe. */
export function defineIdp(config: IdpConfig): ResolvedIdpConfig {
  const fail = (message: string): never => { throw new Error(`sst-idp: ${message}`); };
  for (const [path, keys] of Object.entries(KNOWN_KEYS)) {
    const value = path.split(".").filter(Boolean).reduce<any>((node, key) => node?.[key], config);
    for (const key of Object.keys(value ?? {})) {
      if (!keys.includes(key)) fail(`unknown option ${path ? `${path}.` : ""}${key}`);
    }
  }

  const { brand, access, resources } = config;
  if (!brand?.name?.trim() || /[\r\n<>]/.test(brand.name)) fail("brand.name is required and must be plain text");
  for (const palette of [brand.colors, brand.darkColors]) {
    for (const [key, value] of Object.entries(palette ?? {})) {
      if (!COLOR_KEYS.includes(key as keyof ThemeColors)) fail(`unknown color ${key}`);
      if (!COLOR.test(value)) fail(`color ${key} is not a plain CSS color`);
    }
  }
  if (brand.fontFamily !== undefined && !FONT.test(brand.fontFamily)) fail("brand.fontFamily is not a plain font list");
  if (brand.radius !== undefined && !(brand.radius >= 0 && brand.radius <= 64)) fail("brand.radius must be between 0 and 64");
  for (const link of [brand.legal?.terms, brand.legal?.privacy]) {
    if (link !== undefined && !/^https:\/\//.test(link)) fail("brand.legal links must use https");
  }

  const locales = config.locales ?? ["en"];
  if (!locales.length || new Set(locales).size !== locales.length || locales.some(lang => !LANGS.includes(lang))) {
    fail(`locales must be a unique, non-empty subset of ${LANGS.join(", ")}`);
  }

  if (access?.mode !== "public" && access?.mode !== "allowlist") fail('access.mode must be "public" or "allowlist"');
  if (access.mode === "public" && "domains" in access) fail("access.domains needs the allowlist mode");
  if (access.mode === "allowlist" && access.domains?.some(domain => !DOMAIN.test(domain))) fail("access.domains must be lowercase domain names");

  const password = { signup: true, minLength: 12, requireVerifiedEmail: true, ...config.login?.password };
  if (!Number.isInteger(password.minLength) || password.minLength < 8 || password.minLength > 128) fail("login.password.minLength must be between 8 and 128");
  // Without the proof, anybody could hold an account under somebody else's address.
  if (!password.requireVerifiedEmail && access.mode === "public") fail("public access requires login.password.requireVerifiedEmail");
  if (!password.requireVerifiedEmail && access.mode === "allowlist" && access.domains?.length) fail("access.domains requires login.password.requireVerifiedEmail");
  if (config.email) parseSender(config.email.from);
  else if (password.requireVerifiedEmail) fail("email.from is required to verify addresses");

  if (!resources?.length) fail("at least one resource is required");
  if (!isHttpsUrl(resources[0].id)) fail("the first resource must be an HTTPS URL without query or fragment");
  const ids = new Set<string>();
  for (const resource of resources) {
    if (ids.has(resource.id)) fail(`duplicate resource ${resource.id}`);
    ids.add(resource.id);
    if (!isHttpsUrl(resource.id) && !/^urn:[a-z0-9][a-z0-9-]{1,31}:[^\s#?]+$/i.test(resource.id)) fail(`resource ${resource.id} must be an HTTPS URL or a URN`);
    if (!resource.scopes?.length) fail(`resource ${resource.id} has no scopes`);
    for (const scope of resource.scopes) {
      if (!/^[\x21\x23-\x5b\x5d-\x7e]+$/.test(scope.id)) fail(`scope "${scope.id}" is not a valid OAuth scope`);
      if (IDENTITY_SCOPES.includes(scope.id)) fail(`scope ${scope.id} is built in`);
    }
    checkTtl(resource.accessTokenTtlSeconds);
  }
  checkTtl(config.tokens?.accessTokenTtlSeconds);
  function checkTtl(seconds: number | undefined) {
    if (seconds !== undefined && !(Number.isInteger(seconds) && seconds >= 60 && seconds <= 86_400)) fail("access token lifetime must be 60 to 86400 seconds");
  }
  const signingAlgorithm = config.tokens?.signingAlgorithm ?? "EdDSA";
  if (!["EdDSA", "ES256", "RS256"].includes(signingAlgorithm)) fail("tokens.signingAlgorithm must be EdDSA, ES256 or RS256");

  return {
    ...config,
    locales,
    login: { password, google: { enabled: false, signup: true, ...config.login?.google }, passkeys: config.login?.passkeys ?? true },
    tokens: { signingAlgorithm, accessTokenTtlSeconds: config.tokens?.accessTokenTtlSeconds ?? 600 },
    clients: { dynamicRegistration: true, metadataDocuments: true, refusedMetadataDomains: [], ...config.clients },
  };
}

/** Scopes used when a client does not ask for any. */
export function defaultScopes(config: Pick<ResolvedIdpConfig, "resources">): string[] {
  const own = config.resources.flatMap(resource => resource.scopes).filter(scope => scope.default !== false).map(scope => scope.id);
  return [...new Set(["openid", "profile", "email", ...own, "offline_access"])];
}

export function allScopes(config: Pick<ResolvedIdpConfig, "resources">): string[] {
  return [...new Set([...defaultScopes(config), ...config.resources.flatMap(resource => resource.scopes.map(scope => scope.id))])];
}
