# Deployment

`IdentityProvider` creates the D1 database, the Worker with its domain and the bindings. It has been tested
against stand-ins for the SST components, not yet by a real deployment from this package.

1. The domain has to be in a zone of the same Cloudflare account, and the sender's domain has to be set up in
   Cloudflare Email Sending.
2. Set the secrets. Their names start with the name of the component, here `Id`:

   ```sh
   sst secret set IdAuthSecret "$(openssl rand -hex 32)"
   sst secret set IdAllowedEmails "a@example.com,b@example.com"   # allowlist only
   sst secret set IdGoogleClientId "..."                          # Google only
   sst secret set IdGoogleClientSecret "..."
   ```

   The redirect address for the Google client is `https://<domain>/api/auth/callback/google`.
   Do not change `IdAuthSecret` later: it encrypts the signing keys in the database.
3. `sst deploy --stage <stage>`
4. Apply the migrations from `node_modules/sst-idp/migrations` with `wrangler d1 migrations apply`. Do this
   before the first visitor and after every upgrade that adds a file there.
5. Open `https://<domain>/health` and `https://<domain>/.well-known/openid-configuration`.
