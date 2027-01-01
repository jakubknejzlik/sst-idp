# sst-idp

> **Unofficial community project.** Not affiliated with, endorsed by, or maintained by SST / Anomaly.
> "SST" refers only to the deployment tool this package targets.

Your own OAuth 2.1 and OpenID Connect identity provider on Cloudflare, described by one typed
configuration object and deployed with **SST v4**. The protocol engine is
[Better Auth](https://www.better-auth.com/); this package adds the safe defaults, the pages, the mails,
the database schema and the deployment.

**Status: early.** The foundation works and is tested, but nothing has been published to npm and the
configuration may still change.

## What you get

- Sign-in with email and password, passkeys and optionally Google. Addresses are verified by mail.
- OpenID Connect discovery, ID tokens, userinfo and JWKS. Tokens signed with EdDSA, ES256 or RS256.
- Authorization code flow with PKCE, rotating refresh tokens and a consent page that names the real host
  of the application.
- Ready for MCP clients such as ChatGPT and Claude: Client ID Metadata Documents, dynamic client
  registration, protected resource metadata and resource-bound tokens.
- Pages and mails in English and Czech with your name, logo, colors, font and texts.

## Use

An instance is three files. [examples/minimal](examples/minimal) has the smallest one and
[examples/branded](examples/branded) has its own look, two languages, an allowlist and two resources.

```ts
// idp.config.ts
import { defineIdp } from "sst-idp";

export default defineIdp({
  brand: { name: "Example ID", colors: { accent: "#1d6b57" } },
  access: { mode: "public" },
  email: { from: "Example ID <no-reply@id.example.com>" },
  resources: [{
    id: "https://api.example.com/mcp",
    scopes: [{ id: "notes:read", description: "Read your notes" }],
  }],
});
```

```ts
// worker.ts
import { createIdpWorker } from "sst-idp/worker";
import config from "./idp.config";

export default createIdpWorker(config);
```

```ts
// sst.config.ts, inside run()
const { IdentityProvider } = await import("sst-idp/sst");
const { default: config } = await import("./idp.config");
new IdentityProvider("Id", {
  config, handler: "worker.ts", domain: "id.example.com", accountId: "<Cloudflare account ID>",
});
```

All options are in [docs/config.md](docs/config.md), deployment steps in [docs/deploy.md](docs/deploy.md).

## Develop

```sh
npm ci
npm test                           # builds, then runs the examples on workerd with a real D1
npm run dev:example -- branded     # http://localhost:8787, mails are printed to the terminal
npm run db:check                   # migrations match the schema the code needs
```

This repository is public. Names, domains, accounts and settings of real instances stay in the
instances' own repositories, see [ADR 0003](docs/adr/0003-public-code-provenance.md).

## License

[MIT](LICENSE)
