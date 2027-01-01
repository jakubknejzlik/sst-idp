import { decodeJwt, decodeProtectedHeader } from "jose";
import { afterAll, beforeAll, expect, it } from "vitest";
import { CALLBACK, PASSWORD, signedPart, Visitor } from "./client.js";
import { startExample, type Running } from "./harness.mjs";

const TOOLS = "https://mcp.larch.example/mcp";
const API = "urn:larch:api";
let idp: Running;
let user: Visitor;
beforeAll(async () => {
  idp = await startExample("branded", { origin: "https://id.larch.example", env: { ALLOWED_EMAILS: "guest@elsewhere.test" } });
  user = new Visitor(idp);
  await user.join("anna@larch.example");
});
afterAll(() => idp.stop());

it("lets in the domain and the listed guest, nobody else", async () => {
  await new Visitor(idp).join("guest@elsewhere.test");
  const stranger = await new Visitor(idp).signUp("someone@elsewhere.test");
  expect([stranger.status, stranger.body.code]).toEqual([403, "SIGN_UP_NOT_ALLOWED"]);
});

it("keeps somebody removed from the allowlist out", async () => {
  await new Visitor(idp).join("leaver@larch.example");
  await idp.db.prepare('UPDATE "user" SET "email" = ? WHERE "email" = ?').bind("leaver@gone.test", "leaver@larch.example").run();
  const attempt = await new Visitor(idp).signIn("leaver@gone.test", PASSWORD);
  expect([attempt.status, attempt.body.code]).toEqual([403, "SIGN_IN_NOT_ALLOWED"]);
});

it("ends the open sessions and tokens of somebody removed from the allowlist", async () => {
  // Each way of using the access is the first one after the removal.
  const attempts: [string, (person: Visitor, client: string, token: string) => Promise<void>][] = [
    ["account", async person => { expect((await person.open("/account")).status).toBe(302); }],
    ["refresh", async (person, client, token) => {
      const { status, body } = await person.refresh(client, token, TOOLS);
      expect([status, body.access_token]).toEqual([400, undefined]);
    }],
    ["authorize", async person => {
      const { client_id } = await person.register();
      expect((await person.authorize({ client_id, scope: "trees:read", resource: TOOLS })).location.pathname).toBe("/login");
    }],
  ];
  for (const [name, attempt] of attempts) {
    const before = `${name}@larch.example`, after = `${name}@gone.test`;
    const person = new Visitor(idp);
    await person.join(before);
    const { client_id } = await person.register();
    const { body } = await person.tokens({ client_id, scope: "openid trees:read offline_access", resource: TOOLS });
    // A consent page opened before the removal must not work after it.
    const open = (await person.authorize({ client_id: (await person.register()).client_id, scope: "trees:read", resource: TOOLS })).location;
    await idp.db.prepare('UPDATE "user" SET "email" = ? WHERE "email" = ?').bind(after, before).run();
    await attempt(person, client_id, body.refresh_token);
    expect((await person.post("/oauth2/consent", { accept: true, oauth_query: signedPart(open) })).status).toBe(401);
    for (const table of ["session", "oauthRefreshToken", "oauthAccessToken", "oauthConsent"]) {
      const left = await idp.db.prepare(`SELECT count(*) AS n FROM "${table}" t JOIN "user" u ON u."id" = t."userId" WHERE u."email" = ?`).bind(after).first<{ n: number }>();
      expect([name, table, left!.n]).toEqual([name, table, 0]);
    }
  }
});

it("does not exchange a code after the removal", async () => {
  const person = new Visitor(idp);
  await person.join("code@larch.example");
  const { client_id } = await person.register();
  await person.tokens({ client_id, scope: "trees:read", resource: TOOLS });
  const { location, verifier } = await person.authorize({ client_id, scope: "trees:read", resource: TOOLS });
  await idp.db.prepare('UPDATE "user" SET "email" = ? WHERE "email" = ?').bind("code@gone.test", "code@larch.example").run();
  const { status, body } = await person.post("/oauth2/token", new URLSearchParams({
    grant_type: "authorization_code", client_id, code: location.searchParams.get("code")!, code_verifier: verifier, redirect_uri: CALLBACK, resource: TOOLS,
  }));
  expect([status, body.access_token]).toEqual([400, undefined]);
});

it("shows its own look and language", async () => {
  const visitor = new Visitor(idp);
  const english = await (await visitor.open("/login")).text();
  expect(english).toContain("Welcome back");
  expect(english).toContain('src="/logo.svg"');
  expect(english).toContain("For the people of Larch");
  expect(english).not.toContain("Continue with Google"); // No Google credentials here.
  const czech = await visitor.open("/login?lang=cs");
  expect(await czech.text()).toContain("Přihlášení");
  expect(await (await visitor.open("/sign-up")).text()).toContain("Nový účet"); // Remembered.
  expect(await (await visitor.open("/idp.css")).text()).toContain("--accent:#1d6b57");
});

it("signs with RS256", async () => {
  const { client_id } = await user.register();
  const { body } = await user.tokens({ client_id, scope: "trees:read", resource: TOOLS });
  expect(decodeProtectedHeader(body.access_token).alg).toBe("RS256");
  expect(decodeJwt(body.access_token).aud).toBe(TOOLS);
});

it("gives a destructive scope only when it is asked for by name", async () => {
  const { client_id } = await user.register();
  const silent = await user.tokens({ client_id, resource: TOOLS });
  expect(silent.body.scope).toContain("trees:write");
  expect(silent.body.scope).not.toContain("trees:fell");
  expect((await user.tokens({ client_id, scope: "trees:fell", resource: TOOLS })).body.scope).toBe("trees:fell");
});

it("keeps the clients, scopes and lifetimes of two resources apart", async () => {
  const tools = await user.register();
  const api = await user.register({ resources: [API] });
  expect(api.resources).toEqual([API]);
  expect((await user.authorize({ client_id: tools.client_id, scope: "api:use", resource: API })).location.searchParams.get("error")).toBe("invalid_target");
  expect((await user.authorize({ client_id: api.client_id, scope: "trees:read", resource: TOOLS })).location.searchParams.get("error")).toBe("invalid_target");
  const both = await user.post("/oauth2/register", { redirect_uris: ["https://client.test/callback"], token_endpoint_auth_method: "none", resources: [API, TOOLS] });
  expect(both.status).toBe(400);
  const { body } = await user.tokens({ client_id: api.client_id, scope: "openid api:use trees:read", resource: API });
  const claims = decodeJwt(body.access_token);
  expect(claims.scope).toBe("openid api:use");
  expect(claims.exp! - claims.iat!).toBe(3600);
});
