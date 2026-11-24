# Architecture

## Layers

```
          instance repo (private): idp.config.ts + sst.config.ts + secrets
                               |
                 @sst-idp/sst  IdentityProvider component (SST v4)
                               |
     +-------------------------+--------------------------+
     |                         |                          |
@sst-idp/core            @sst-idp/ui               @sst-idp/runtime-cf
Better Auth builder      branded pages, i18n       Worker entry, router,
plugins + policies                                 D1 / KV / Email bindings
     |
Better Auth (oauth-provider, mcp, cimd, passkey, jwt) + instance plugins
```

### core
- `defineIdp(config)` returns a typed, validated config object.
- `createAuth(config, env, extensions)` builds the `betterAuth({...})` options:
  - fixed plugin order: `passkey` → `jwt` → `mcp`(oauth-provider) → `cimd` → instance plugins.
    Order matters (hooks run in plugin order; `cimd` extends the oauth-provider).
  - **resource policy**: list of resources (HTTPS MCP resources and `urn:` API audiences), each with its
    scopes, which clients may obtain it, and token TTL.
  - **scope families**: OIDC identity scopes (`openid profile email`) vs data scopes per resource;
    RFC 9728 metadata advertises data scopes only.
  - **claims hook**: base claims (`sub iss aud scope exp`) + per-audience extension point.
    Default: e-mail only for verified users and only for audiences that opt in.
  - **CIMD host allowlist** with strict URL parsing (hostname, `https:` only).
- `authSchemaOptions` (schema-affecting plugins only) for schema generation.

### runtime-cf
- Worker `fetch` handler: health, static assets (logo/favicon/fonts), UI routes, `/api/auth/*`,
  well-known aliases (RFC 8414 path insertion), CORS for trusted origins, rate limiting (KV).
- Storage: D1 (raw binding passed to Better Auth). Optional jurisdiction (e.g. EU).
- Email: Cloudflare Email Sending binding (verification, reset, security notices).

### sst
- `new IdentityProvider(name, { config, domain, secrets, d1, transform })`
- Creates Worker, D1, KV, custom domain; injects plain bindings from config and secret bindings from SST secrets.
- Stage guards: optional `allowedStages`, staging-only settings refused on production.
- Runs migrations (incl. templated client/resource seeds) as a deploy step.

### ui
- Server-rendered pages: sign-in, sign-up, verify, reset, account (passkeys), consent.
- Branding: name, logo, colors, font, legal links; locales.
- Override any page via `ui.pages.<name>` (escape hatch).

## Trust model
- The IdP is the only issuer. Resource servers validate tokens locally via JWKS:
  signature, `iss`, `exp`/`nbf`, `aud` == own resource, required scopes; 401 + `WWW-Authenticate` on failure.
- No token passthrough: a resource server never forwards a received token to another resource server.
  Calls to a second API use their own audience (separate token) or in-process domain calls.
- Workspace/tenant authorization lives in the application, keyed by `(iss, sub)`.

## Future: AWS adapter
`runtime-aws` (Lambda + DynamoDB via a Better Auth adapter) behind the same `core` config. Not started;
must not change the `core` API.
