import { describe, expect, it } from "vitest";
import { defineIdp, type IdpConfig } from "../src/config.js";
import { emailPolicy } from "../src/env.js";
import { isAllowedMetadataUrl } from "../src/cimd.js";
import { redact } from "../src/log.js";
import { html, Markup } from "../src/ui/html.js";
import { messagesFor } from "../src/ui/messages.js";
import { stylesheet } from "../src/ui/theme.js";

const valid: IdpConfig = {
  brand: { name: "Test ID" }, access: { mode: "public" }, email: { from: "Test ID <id@example.com>" },
  resources: [{ id: "https://api.example.com/mcp", scopes: [{ id: "a:read", description: "Read" }] }],
};

describe("defineIdp", () => {
  it("fills in safe defaults", () => {
    const config = defineIdp(valid);
    expect(config.login).toEqual({ password: { signup: true, minLength: 12, requireVerifiedEmail: true }, google: { enabled: false, signup: true }, passkeys: true });
    expect(config.tokens).toEqual({ signingAlgorithm: "EdDSA", accessTokenTtlSeconds: 600 });
  });
  it.each<[string, object]>([
    ["unknown option brand.colour", { brand: { name: "X", colour: "red" } }],
    ["unknown option secret", { secret: "x" }],
    ["unknown option login.password.verify", { login: { password: { verify: false } } }],
    ["not a plain CSS color", { brand: { name: "X", colors: { accent: "red;}body{display:none" } } }],
    ["not a plain font list", { brand: { name: "X", fontFamily: "a;}b{" } }],
    ["must use https", { brand: { name: "X", legal: { terms: "javascript:alert(1)" } } }],
    ["public access requires", { login: { password: { requireVerifiedEmail: false } } }],
    ["access.domains requires", { access: { mode: "allowlist", domains: ["example.com"] }, login: { password: { requireVerifiedEmail: false } } }],
    ["email.from is required", { email: undefined }],
    ["access.mode", { access: undefined }],
    ["at least one resource", { resources: [] }],
    ["first resource must be an HTTPS URL", { resources: [{ id: "urn:x1:api", scopes: [{ id: "a", description: "" }] }] }],
    ["is built in", { resources: [{ id: "https://a.example", scopes: [{ id: "openid", description: "" }] }] }],
    ["duplicate resource", { resources: [valid.resources[0], valid.resources[0]] }],
    ["60 to 86400", { tokens: { accessTokenTtlSeconds: 5 } }],
    ["locales", { locales: ["xx"] }],
  ])("rejects: %s", (message, change) => {
    expect(() => defineIdp({ ...valid, ...change } as IdpConfig)).toThrow(message);
  });
});

it("the allowlist matches whole addresses and whole domains only", () => {
  const allowed = emailPolicy(defineIdp({ ...valid, access: { mode: "allowlist", domains: ["example.com"] } }), { ALLOWED_EMAILS: " Guest@Other.test ," });
  expect(["a@example.com", "A@EXAMPLE.com", "guest@other.test"].map(allowed)).toEqual([true, true, true]);
  expect(["a@sub.example.com", "a@notexample.com", "example.com@evil.test", "x@other.test", ""].map(allowed)).toEqual([false, false, false, false, false]);
});

it("client metadata is fetched only from public HTTPS hosts", () => {
  expect(isAllowedMetadataUrl("https://client.dev/oauth/client.json")).toBe(true);
  for (const url of ["http://client.dev/c.json", "https://127.0.0.1/c.json", "https://0x7f000001/c.json", "https://[::1]/c.json", "https://localhost/c.json",
    "https://metadata.internal/c.json", "https://intranet/c.json", "https://client.dev:8443/c.json", "https://user@client.dev/c.json", "https://id.own.dev/c.json"]) {
    expect(isAllowedMetadataUrl(url, ["own.dev"]), url).toBe(false);
  }
});

it("logs lose mail links, addresses, tokens and secrets", () => {
  const line = redact("user a@b.example https://id.example.com/api/auth/verify-email?token=abc&x=1 Bearer zzz hunter2 /login?code=5", ["hunter2"]);
  expect(line).not.toMatch(/a@b|abc|zzz|hunter2|code=5/);
});

it("markup escapes every value unless it is markup already", () => {
  expect(html`<a title="${`"'<&>`}">${[html`<b>${"<i>"}</b>`, false, null, 0]}</a>`.toString()).toBe('<a title="&quot;&#39;&lt;&amp;&gt;"><b>&lt;i&gt;</b>0</a>');
  expect(html`${new Markup("<br>")}`.toString()).toBe("<br>");
});

it("texts carry the brand and can be overridden, colors reach the stylesheet", () => {
  const config = defineIdp({ ...valid, locales: ["cs", "en"], messages: { cs: { signInTitle: "Vítejte v {brand}" } }, brand: { name: "Test ID", colors: { accent: "#123456" }, darkColors: { accent: "#abcdef" } } });
  expect(messagesFor(config, "cs").signInTitle).toBe("Vítejte v Test ID");
  expect(messagesFor(config, "en").passwordHint).toBe("Use at least 12 characters.");
  expect(Object.values(messagesFor(config, "en")).join()).not.toMatch(/\{(?!app\})/);
  expect(stylesheet(config.brand)).toMatch(/--accent:#123456;[\s\S]*prefers-color-scheme:dark[\s\S]*--accent:#abcdef;/);
});
