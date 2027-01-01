# Configuration

`defineIdp(config)` validates the object, fills in the defaults and throws on an unknown or unsafe option.
Secrets never belong here. The types in [`src/config.ts`](../src/config.ts) document every field.

| Option | Meaning | Default |
|---|---|---|
| `brand.name` | Name in pages, mails and passkey prompts | required |
| `brand.logoSvg`, `brand.faviconSvg` | Inline SVG, served from the provider's own origin | name as text, its first letter |
| `brand.colors`, `brand.darkColors` | `background`, `surface`, `text`, `muted`, `border`, `accent`, `accentText`, `danger` | neutral light theme only |
| `brand.radius`, `brand.fontFamily` | Corner radius in pixels, CSS font list | 10, system font |
| `brand.supportEmail`, `brand.legal`, `brand.notice` | Footer links and a note on the sign-in pages | none |
| `locales` | `en`, `cs`; the first one is the fallback | `["en"]` |
| `messages` | Your own wording of any text in [`src/ui/messages.ts`](../src/ui/messages.ts) | none |
| `access` | `{ mode: "public" }`, or `{ mode: "allowlist", domains }` with single addresses in the `ALLOWED_EMAILS` secret | required |
| `login.password` | `signup`, `minLength`, `requireVerifiedEmail` | `true`, 12, `true` |
| `login.google` | `enabled`, `signup`; works once both Google secrets are set | off |
| `login.passkeys` | Passkeys as an additional way to sign in | `true` |
| `email.from` | Sender of the mails | required to verify addresses |
| `resources` | Audiences of access tokens with their scopes and lifetimes | required |
| `tokens` | `signingAlgorithm`, `accessTokenTtlSeconds` | `EdDSA`, 600 |
| `clients` | `dynamicRegistration`, `metadataDocuments`, `refusedMetadataDomains` | `true`, `true`, none |
| `extensions` | See below | none |

## Resources and scopes

The first resource must be an HTTPS URL and is linked to every new client. Others may also be URNs; a
client gets one only by naming it in `resources` during registration, and then it does not get the first
one. A scope with `default: false` is not advertised and is granted only to a client that asks for it by
name, which suits destructive permissions.

Clients should always send `resource`. Without it the consent page cannot say who the access is for, and the
client gets an opaque token without an audience, which a resource server must not accept.

The database keeps every resource it has ever seen. One that disappears from the configuration is
disabled the next time anybody asks for a token.

## Email verification

With `requireVerifiedEmail` nobody gets a session before opening a mailed link and signing in there with the
password, and Google joins an
existing account only if its address has been verified. Setting a new password through a mailed link
verifies the address too. Turning the option off is allowed only with an allowlist of single addresses.

## Extensions

- `plugins`: Better Auth plugins appended after the built-in ones. A plugin with its own tables needs its
  own migration in the instance.
- `routes(request, env)`: runs before the built-in routes; return `undefined` to pass the request on.
- `betterAuth(options)`: last-resort change of the final options. It can undo the built-in safeguards.
- `createIdpWorker(config, { mail })`: another way of sending mail than the Cloudflare binding.
