import { betterAuth, type BetterAuthOptions } from "better-auth";
import { APIError, createAuthMiddleware, getAuthoritativeSessionFromCtx } from "better-auth/api";
import { verifyJWT } from "better-auth/crypto";
import { jwt } from "better-auth/plugins";
import { passkey } from "@better-auth/passkey";
import { mcp } from "@better-auth/mcp";
import { guardAccess, revokeAccess } from "./access.js";
import type { createCimdPlugin } from "./cimd.js";
import { allScopes, defaultScopes, IDENTITY_SCOPES, type ResolvedIdpConfig } from "./config.js";
import { emailPolicy, type IdpEnv } from "./env.js";
import { googleProvider } from "./google.js";
import { createAuthLogger } from "./log.js";
import { sendMail, type MailTransport } from "./mail.js";
import { resolveLang } from "./ui/messages.js";

export const PASSKEY_FRESH_SECONDS = 15 * 60;

export interface AuthRuntime {
  /** Keep work such as mail delivery alive after the response. */
  waitUntil?: (promise: Promise<unknown>) => void;
  mail?: MailTransport;
  /** Shared across requests, see createCimdPlugin. */
  cimdPlugin?: ReturnType<typeof createCimdPlugin>;
}

/** Better Auth options of one request. The migration generator reads the same ones. */
export function authOptions(config: ResolvedIdpConfig, env: IdpEnv, runtime: AuthRuntime = {}) {
  const origin = env.IDP_ORIGIN;
  const isAllowed = emailPolicy(config, env);
  const { password, google } = config.login;
  const [primary, ...extra] = config.resources;
  const extraIds = extra.map(resource => resource.id);
  const resourceIds = config.resources.map(resource => resource.id);
  const mail = runtime.mail ?? env.EMAIL;
  // The authorization request to resume after the address is verified.
  let pendingAuthorization = "";

  // A client registered for an extra resource; null for a client of the primary one.
  const requestedExtra = (body: { resources?: unknown } | undefined): string | null => {
    const requested = Array.isArray(body?.resources) ? [...new Set(body.resources)] : [];
    if (!requested.some(resource => extraIds.includes(resource))) return null;
    if (requested.length !== 1) throw new APIError("BAD_REQUEST", {
      error: "invalid_target", error_description: "Register a separate client for each resource.",
    });
    return requested[0] as string;
  };

  const options = {
    appName: config.brand.name,
    logger: createAuthLogger([env.BETTER_AUTH_SECRET, env.GOOGLE_CLIENT_ID, env.GOOGLE_CLIENT_SECRET]),
    baseURL: origin,
    basePath: "/api/auth",
    secret: env.BETTER_AUTH_SECRET,
    database: env.DB,
    trustedOrigins: [origin],
    session: { freshAge: PASSKEY_FRESH_SECONDS },
    advanced: {
      ipAddress: { ipAddressHeaders: ["cf-connecting-ip"] },
      ...(runtime.waitUntil ? { backgroundTasks: { handler: runtime.waitUntil } } : {}),
    },
    // A mailed link alone must not verify an address, see the sign-in hook below.
    disabledPaths: ["/token", "/link-social", "/verify-email"],
    rateLimit: { enabled: true, storage: "database" as const, window: 60, max: 60 },
    onAPIError: { errorURL: `${origin}/login?google_error=1` },

    emailAndPassword: {
      enabled: true,
      disableSignUp: !password.signup,
      minPasswordLength: password.minLength,
      requireEmailVerification: password.requireVerifiedEmail,
      resetPasswordTokenExpiresIn: 15 * 60,
      revokeSessionsOnPasswordReset: true,
      sendResetPassword: async ({ user, token }, request) => {
        if (!isAllowed(user.email)) return;
        // Ignore the caller's redirectTo: both the link and its target stay on this origin.
        const url = new URL(`/api/auth/reset-password/${encodeURIComponent(token)}`, origin);
        url.searchParams.set("callbackURL", `${origin}/reset-password`);
        await sendMail(mail, config, "reset", resolveLang(config, request), user.email, url.href);
      },
      // Opening the mailed link proves the mailbox as well as a verification link does.
      // Whoever knew the old password must not keep a token or a consent either.
      onPasswordReset: async ({ user }) => {
        await revokeAccess(env.DB, user.id);
        await env.DB.prepare('UPDATE "user" SET "emailVerified" = 1 WHERE "id" = ?').bind(user.id).run();
      },
      onExistingUserSignUp: async ({ user }, request) => {
        if (!isAllowed(user.email)) return;
        await sendMail(mail, config, "existing", resolveLang(config, request), user.email, `${origin}/forgot-password`);
      },
    },
    emailVerification: {
      sendOnSignUp: password.requireVerifiedEmail,
      sendOnSignIn: password.requireVerifiedEmail,
      expiresIn: 24 * 60 * 60,
      sendVerificationEmail: async ({ user, token }, request) => {
        if (!isAllowed(user.email)) return;
        const url = new URL(`/login?${pendingAuthorization}`, origin);
        url.searchParams.set("verify", token);
        await sendMail(mail, config, "verify", resolveLang(config, request), user.email, url.href);
      },
    },

    socialProviders: googleProvider(config, env),
    account: { accountLinking: {
      enabled: true, disableImplicitLinking: false, allowDifferentEmails: false, updateUserInfoOnLink: false, trustedProviders: [],
      // An account whose address nobody proved may belong to a stranger. Its owner
      // proves the address with a verification or reset link before Google can join it.
      requireLocalEmailVerified: password.requireVerifiedEmail,
    } },
    user: { validateUserInfo: async ({ user, source }) => {
      if (source.method !== "oauth" || source.oauth?.providerId !== "google" || source.action !== "link-account") return;
      const email = typeof user.email === "string" ? user.email.toLowerCase() : "";
      // Count case-insensitively: accounts that differ only in case must fail closed.
      const matches = await env.DB.prepare('SELECT id FROM user WHERE lower(email) = ? LIMIT 2').bind(email).all<{ id: string }>();
      if (user.emailVerified !== true || !isAllowed(email) || matches.results.length !== 1 || matches.results[0].id !== user.id) {
        return { error: "google_sign_in_blocked", errorDescription: "Unable to sign in with Google." };
      }
    } },

    databaseHooks: {
      session: { create: { before: async (session, ctx) => {
        // Covers every sign-in method, including addresses removed from the allowlist.
        const user = await ctx?.context.internalAdapter.findUserById(session.userId);
        if (!user || !isAllowed(user.email)) throw new APIError("FORBIDDEN", { code: "SIGN_IN_NOT_ALLOWED", message: "This account may not sign in here." });
      } } },
      user: {
        create: { before: async (user: { email: string }) => {
          if (!isAllowed(user.email)) throw new APIError("FORBIDDEN", { code: "SIGN_UP_NOT_ALLOWED", message: "This address may not sign up here." });
        } },
        update: { before: async (_user, ctx) => {
          // Google may add a login and a session to an account, never change the account.
          if (ctx?.path === "/callback/:id" && ctx.params?.id === "google") return false;
        } },
      },
    },

    hooks: { before: createAuthMiddleware(async ctx => {
      if (["/sign-in/email", "/sign-up/email"].includes(ctx.path) && typeof ctx.body?.oauth_query === "string") {
        pendingAuthorization = new URLSearchParams(ctx.body.oauth_query).toString();
      }
      if (ctx.path === "/sign-in/email" && typeof ctx.body?.verification === "string") {
        // The link proves the mailbox and the password proves who signed up. Only both
        // together verify the address: a stranger may have signed up with it first, and
        // its owner would otherwise confirm the stranger's password.
        const proof = await verifyJWT<{ email?: string }>(ctx.body.verification, ctx.context.secret);
        const email = String(ctx.body.email).toLowerCase();
        const found = proof?.email === email ? await ctx.context.internalAdapter.findUserByEmail(email, { includeAccounts: true }) : null;
        const hash = found?.accounts.find(account => account.providerId === "credential")?.password;
        if (found && !found.user.emailVerified && hash && await ctx.context.password.verify({ hash, password: String(ctx.body.password) })) {
          await ctx.context.internalAdapter.updateUser(found.user.id, { emailVerified: true });
        }
      }
      if (ctx.path === "/sign-up/email" && typeof ctx.body?.email === "string" && !isAllowed(ctx.body.email)) {
        // The database hook refuses too, but the sign-up endpoint hides its error
        // and would promise a mail that never comes.
        throw new APIError("FORBIDDEN", { code: "SIGN_UP_NOT_ALLOWED", message: "This address may not sign up here." });
      }
      if (ctx.path === "/oauth2/register") requestedExtra(ctx.body);
      if (["/oauth2/authorize", "/oauth2/token"].includes(ctx.path)) {
        // Resources are authorized from database rows, which outlive the configuration.
        // Disable the removed ones, so old codes and refresh tokens cannot use them either.
        await ctx.context.adapter.updateMany({
          model: "oauthResource",
          where: [{ field: "identifier", operator: "not_in", value: resourceIds }],
          update: { disabled: true },
        });
      }
      if (ctx.path === "/oauth2/authorize") {
        // Without a scope the provider would use everything the client may ever ask for.
        const params = ctx.method === "POST" ? ctx.body : ctx.query;
        if (params && params.scope === undefined) params.scope = defaultScopes(config).join(" ");
      }
      if (ctx.path === "/oauth2/update-consent" && Array.isArray(ctx.body?.update?.scopes)) {
        // Consent may be narrowed here. Adding a scope needs a new consent screen.
        const session = await getAuthoritativeSessionFromCtx(ctx);
        if (!session) throw new APIError("UNAUTHORIZED");
        const consent = await ctx.context.adapter.findOne<{ scopes: string[] }>({
          model: "oauthConsent",
          where: [{ field: "id", value: ctx.body.id }, { field: "userId", value: session.user.id }],
        });
        if (!consent) throw new APIError("NOT_FOUND");
        if (ctx.body.update.scopes.some((scope: string) => !consent.scopes.includes(scope))) {
          throw new APIError("BAD_REQUEST", { code: "CONSENT_SCOPE_EXPANSION_REQUIRES_AUTHORIZATION", message: "Adding scopes requires a new authorization request." });
        }
      }
      if (ctx.path === "/sign-in/social" && ctx.body?.provider === "google") {
        // Callers must not widen the identity request or change its parameters.
        ctx.body.scopes = undefined;
        ctx.body.additionalParams = undefined;
      }
      if (["/passkey/generate-register-options", "/passkey/verify-registration"].includes(ctx.path)) {
        const session = await getAuthoritativeSessionFromCtx(ctx);
        const age = session ? Date.now() - new Date(session.session.createdAt).getTime() : NaN;
        if (!session || !(age >= 0 && age < PASSKEY_FRESH_SECONDS * 1000)) {
          throw new APIError(session ? "FORBIDDEN" : "UNAUTHORIZED", { code: "PASSKEY_RELOGIN_REQUIRED", message: "Sign in again before adding a passkey." });
        }
        if (!isAllowed(session.user.email)) throw new APIError("FORBIDDEN", { code: "SIGN_IN_NOT_ALLOWED", message: "This account may not use passkeys." });
        if (ctx.body?.name !== undefined) {
          if (typeof ctx.body.name !== "string" || ctx.body.name.trim().length > 64) throw new APIError("BAD_REQUEST", { message: "A passkey name has at most 64 characters." });
          ctx.body.name = ctx.body.name.trim() || undefined;
        }
      }
    }), after: createAuthMiddleware(async ctx => {
      if (ctx.path !== "/oauth2/register") return;
      const resource = requestedExtra(ctx.body);
      const registered = ctx.context.returned as { client_id?: unknown } | undefined;
      if (!resource || typeof registered?.client_id !== "string") return;
      // The primary resource is linked to every new client. Unlink it from a client
      // of another resource, so that one client never gets tokens for both.
      await ctx.context.adapter.deleteMany({
        model: "oauthClientResource",
        where: [{ field: "clientId", value: registered.client_id }, { field: "resourceId", value: primary.id }],
      });
      return ctx.json({ ...registered, resources: [resource] });
    }) },

    plugins: [
      // The order matters: hooks run in it, and cimd extends the OAuth provider.
      ...(config.login.passkeys ? [passkey({
        rpID: new URL(origin).hostname,
        origin,
        rpName: config.brand.name,
        registration: {
          requireSession: true,
          afterVerification: async ({ ctx, verification }) => {
            const existing = await ctx.context.adapter.findOne({ model: "passkey", where: [{ field: "credentialID", value: verification.registrationInfo!.credential.id }] });
            if (existing) throw new APIError("BAD_REQUEST", { code: "PASSKEY_ALREADY_EXISTS", message: "This passkey is already registered." });
          },
        },
        authenticatorSelection: { residentKey: "required", userVerification: "required" },
      })] : []),
      jwt({ disableSettingJwtHeader: true, jwks: { keyPairConfig: { alg: config.tokens.signingAlgorithm } }, jwt: { issuer: origin } }),
      mcp({
        loginPage: "/login",
        consentPage: "/consent",
        resource: primary.id,
        resources: config.resources.map(resource => ({
          identifier: resource.id,
          name: resource.name ?? resource.id,
          allowedScopes: [...IDENTITY_SCOPES, ...resource.scopes.map(scope => scope.id)],
          accessTokenTtl: resource.accessTokenTtlSeconds ?? config.tokens.accessTokenTtlSeconds,
        })),
        // The configuration is the only source of resources.
        resourceSeedMode: "overwrite",
        ...(extraIds.length ? { clientRegistrationAllowedResources: extraIds } : {}),
        enforcePerClientResources: true,
        scopes: allScopes(config),
        advertisedMetadata: { scopes_supported: defaultScopes(config) },
        grantTypes: ["authorization_code", "refresh_token"],
        refreshTokenReuseInterval: 0,
        // The provider caps every resource at this value, so it has to be the longest one.
        accessTokenExpiresIn: Math.max(config.tokens.accessTokenTtlSeconds, ...config.resources.map(resource => resource.accessTokenTtlSeconds ?? 0)),
        allowDynamicClientRegistration: config.clients.dynamicRegistration,
        allowUnauthenticatedClientRegistration: config.clients.dynamicRegistration,
        clientRegistrationRequirePKCE: true,
        clientRegistrationDefaultApplicationType: "infer",
        clientRegistrationDefaultScopes: defaultScopes(config),
        // Lets a client ask for these explicitly; the user still has to consent.
        clientRegistrationAllowedScopes: allScopes(config),
        clientPrivileges: async () => false,
      }),
      ...(runtime.cimdPlugin ? [runtime.cimdPlugin] : []),
      ...(config.extensions?.plugins ?? []),
    ],
  } satisfies BetterAuthOptions;
  return options;
}

export async function createAuth(config: ResolvedIdpConfig, env: IdpEnv, runtime?: AuthRuntime) {
  const options = authOptions(config, env, runtime);
  const auth = betterAuth((config.extensions?.betterAuth?.(options) ?? options) as typeof options);
  // Better Auth builds this adapter after the plugins start, so a plugin cannot do it.
  guardAccess((await auth.$context).internalAdapter, env.DB, emailPolicy(config, env));
  return auth;
}
export type IdpAuth = Awaited<ReturnType<typeof createAuth>>;
