import type { ResolvedIdpConfig } from "./config.js";

/** Bindings of the identity Worker. `IdentityProvider` in `sst-idp/sst` creates all of them. */
export interface IdpEnv {
  DB: D1Database;
  /** Public origin, for example https://id.example.com. Never taken from the request. */
  IDP_ORIGIN: string;
  BETTER_AUTH_SECRET: string;
  /** Comma-separated addresses for the allowlist mode. */
  ALLOWED_EMAILS?: string;
  GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;
  EMAIL?: SendEmail;
}

export function validateEnv(config: ResolvedIdpConfig, env: IdpEnv): void {
  const url = new URL(env.IDP_ORIGIN);
  const local = url.protocol === "http:" && url.hostname === "localhost";
  if (url.origin !== env.IDP_ORIGIN || (url.protocol !== "https:" && !local)) throw new Error("IDP_ORIGIN must be a bare HTTPS origin");
  if (!env.BETTER_AUTH_SECRET || env.BETTER_AUTH_SECRET.length < 32) throw new Error("BETTER_AUTH_SECRET must have at least 32 characters");
  if (config.access.mode === "allowlist" && !config.access.domains?.length && !env.ALLOWED_EMAILS?.trim()) throw new Error("The allowlist is empty");
}

/** Single decision used for sign-up, every new session and account linking. */
export function emailPolicy(config: ResolvedIdpConfig, env: Pick<IdpEnv, "ALLOWED_EMAILS">): (email: string) => boolean {
  const { access } = config;
  if (access.mode === "public") return () => true;
  const emails = new Set((env.ALLOWED_EMAILS ?? "").split(",").map(email => email.trim().toLowerCase()).filter(Boolean));
  const domains = new Set(access.domains);
  return email => {
    const address = email.toLowerCase();
    return emails.has(address) || domains.has(address.slice(address.lastIndexOf("@") + 1));
  };
}
