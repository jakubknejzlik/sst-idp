# Configuration and escape hatches

Declarative config covers the common case. Anything else goes through explicit, typed escape hatches.
Secrets are **never** part of this object.

```ts
// idp.config.ts (lives in the private instance repo)
import { defineIdp } from "@sst-idp/core";

export default defineIdp({
  issuerPath: "/api/auth",                 // issuer = https://<domain>/api/auth
  brand: {
    name: "Example ID",
    logo: "./assets/logo.svg",
    colors: { primary: "#0b5fff" },
    supportEmail: "support@example.com",
    legal: { terms: "https://example.com/terms", privacy: "https://example.com/privacy" },
  },
  locales: ["en", "cs"],

  login: {
    password: { signup: true, requireVerifiedEmail: true },
    google: { enabled: false },            // client id/secret come from secrets
    passkeys: { enabled: true, signupPath: false },
  },

  email: { from: "Example ID <no-reply@example.com>" },

  // Resources = audiences. One token, one audience.
  resources: [
    {
      id: "https://mcp.example.com/mcp",   // MCP resource (HTTPS, RFC 9728)
      kind: "mcp",
      scopes: ["app:read", "app:write"],
      allowDynamicClients: true,           // DCR / CIMD clients may obtain it
      accessTokenTtl: "1h",
    },
    {
      id: "urn:example:api",               // first-party API audience
      kind: "api",
      scopes: ["api:read", "api:write"],
      claims: { email: "verified-only" },
      m2mTtl: "15m",
    },
  ],

  clients: [
    {
      id: "example-web",
      type: "public-spa",                  // PKCE, no secret
      redirectUris: ["https://app.example.com/auth/callback"],
      scopes: ["openid", "profile", "email"],
      firstParty: true,                    // skip consent
    },
    {
      id: "example-worker",
      type: "m2m",                         // client_credentials
      resources: ["urn:example:api"],
      scopes: ["api:read"],
      secretHashFrom: "EXAMPLE_WORKER_SECRET_HASH",  // SST secret name, not the value
    },
  ],

  cimd: { allowedHosts: ["chatgpt.com"] },
  dcr: { enabled: true },
  tokens: { userAccessTtl: "1h", refreshTtl: "30d", idTokenTtl: "10h" },
});
```

## Escape hatches

| Hatch | Purpose |
|---|---|
| `extensions.plugins: BetterAuthPlugin[]` | append instance-specific Better Auth plugins (after the fixed core order) |
| `extensions.databaseHooks` | merged with core hooks (core first) |
| `extensions.socialProviders` / `genericOAuth` | extra upstream providers (e.g. Keycloak, internal/external Google split) |
| `extensions.claims(info, base)` | per-audience claim extension; must not remove base claims |
| `extensions.routes: (router) => void` | extra Worker routes (e.g. capture endpoints, migrations bridges) |
| `ui.pages.<name>` | replace a rendered page |
| `extensions.migrations` | instance-only SQL migrations, numbered after core |
| `runtime` | custom runtime/storage adapter (future AWS) |
| `extensions.betterAuth(options) => options` | last-resort transform of the final Better Auth options |

Rules:
- Core guarantees (PKCE S256 only, `iss` parameter, one audience per token, CIMD host check) cannot be turned off
  by config; only `extensions.betterAuth` can, and conformance tests must then be explicitly waived per instance.
- Unknown config keys are rejected at build time.
