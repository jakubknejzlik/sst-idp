import { createAuth } from "./auth.js";
import { createCimdPlugin } from "./cimd.js";
import type { ResolvedIdpConfig } from "./config.js";
import { validateEnv, type IdpEnv } from "./env.js";
import { isGoogleEnabled } from "./google.js";
import { logError } from "./log.js";
import type { MailTransport } from "./mail.js";
import { isPagePath, renderError, renderPage } from "./ui/pages.js";

export interface IdpWorkerOptions {
  /** Replaces the Cloudflare Email Sending binding, for example with an HTTP mail API. */
  mail?: (env: IdpEnv) => MailTransport;
}

/** The whole identity provider as a Worker: `export default createIdpWorker(config)`. */
export function createIdpWorker(config: ResolvedIdpConfig, options: IdpWorkerOptions = {}) {
  const cimdPlugin = config.clients.metadataDocuments ? createCimdPlugin(config) : undefined;
  return {
    async fetch(request: Request, env: IdpEnv, ctx: Pick<ExecutionContext, "waitUntil">): Promise<Response> {
      try { validateEnv(config, env); } catch (error) {
        logError({ event: "invalid_configuration" }, error);
        return new Response("Deployment configuration incomplete", { status: 503 });
      }
      const url = new URL(request.url);
      // The issuer and every redirect use the configured origin, never the request's.
      if (url.origin !== env.IDP_ORIGIN) return new Response("Unknown host", { status: 421 });
      const path = url.pathname;
      if (path === "/health") return Response.json({ status: "ok" });
      try {
        const custom = await config.extensions?.routes?.(request, env as unknown as Record<string, unknown>);
        if (custom) return custom;
        // Better Auth starts an async context. Workers cannot share its promises
        // between requests, so every request builds its own instance.
        const auth = createAuth(config, env, { cimdPlugin, mail: options.mail?.(env), waitUntil: promise => ctx.waitUntil(promise) });
        const google = isGoogleEnabled(config, env);
        if (path === "/api/auth-methods" && request.method === "GET") {
          return Response.json({ password: true, passkey: config.login.passkeys, google: { enabled: google, redirectUri: `${env.IDP_ORIGIN}/api/auth/callback/google` } },
            { headers: { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" } });
        }
        if (request.method === "GET") {
          if (isPagePath(path)) return await renderPage(config, request, auth, google);
          if (!path.startsWith("/api/") && !path.startsWith("/.well-known/")) return renderError(config, request, 404);
        }
        const response = await auth.handler(request);
        if (/^\/api\/auth\/(?:request-password-reset|reset-password|verify-email)(?:\/|$)/.test(path)) {
          response.headers.set("Referrer-Policy", "no-referrer");
          response.headers.set("Cache-Control", "no-store");
        }
        return response;
      } catch (error) {
        // Only redacted diagnostics: the path, never the query, body or headers.
        const errorId = crypto.randomUUID();
        logError({ errorId, method: request.method, path }, error, [env.BETTER_AUTH_SECRET, env.GOOGLE_CLIENT_ID, env.GOOGLE_CLIENT_SECRET]);
        return Response.json({ error: "internal_error", errorId }, { status: 500 });
      }
    },
  };
}
export type { IdpEnv } from "./env.js";
export type { Mail, MailTransport } from "./mail.js";
