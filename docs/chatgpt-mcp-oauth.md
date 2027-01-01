# ChatGPT / Codex MCP OAuth conformance

Source: <https://developers.openai.com/plugins/build/auth> (read 2026-11-24).

| Requirement | sst-idp default | Verified on reference deployments* |
|---|---|---|
| OAuth 2.1 authorization code + PKCE, `code_challenge_methods_supported` includes `S256` | `["S256"]` only | yes |
| AS metadata (RFC 8414 or OIDC discovery) with `issuer`, `authorization_endpoint`, `token_endpoint`, `code_challenge_methods_supported`, `token_endpoint_auth_methods_supported` | served under issuer path + RFC 8414 path-insertion alias | yes |
| Protected resource metadata (RFC 9728) `resource`, `authorization_servers`, `scopes_supported` | served by the resource server; core provides a helper | MCP server side |
| `resource` parameter in authorize + token requests; token `aud` = resource | enforced, one audience per token | yes (code) |
| Client registration: CIMD (`client_id_metadata_document_supported: true`) preferred, DCR (`registration_endpoint`) supported | both on; CIMD from any public HTTPS host, `clients.refusedMetadataDomains` narrows it | yes |
| Token endpoint auth for CIMD: `none` or `private_key_jwt` | `none`, `private_key_jwt`, `client_secret_basic`, `client_secret_post` | yes |
| RFC 9207 `iss` in every authorization response incl. errors → stable redirect `https://chatgpt.com/connector_platform_oauth_redirect` | advertised `authorization_response_iss_parameter_supported: true` | yes (metadata) |
| Advertised OIDC scopes requested by default; workspace domain restrictions need `email` + `email_verified: true` in userinfo | identity scopes allowed for MCP clients with consent | to test end-to-end |
| Resource server validates signature (JWKS), `iss`, `exp`/`nbf`, `aud`, scopes; 401 + `WWW-Authenticate: Bearer resource_metadata=...` | helper in core for resource servers | MCP server side |
| M2M | not used by ChatGPT; `client_credentials` is not supported | n/a |

\* Two existing private production deployments of the same Better Auth setup; metadata checked live on 2026-11-24.

Open: end-to-end connector link from ChatGPT against a fresh instance (first staging smoke test).
