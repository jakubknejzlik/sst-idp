import { createLocalJWKSet, jwtVerify } from "jose";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { CALLBACK, mailedLink, PASSWORD, signedPart, Visitor } from "./client.js";
import { startExample, type Running } from "./harness.mjs";

const RESOURCE = "https://api.example.com/mcp";
const CIMD = "https://agent.client.dev/oauth/client.json";
let idp: Running;
const fetched: string[] = [];
beforeAll(async () => {
  idp = await startExample("minimal", { fetch: request => {
    fetched.push(request.url);
    if (request.url === CIMD) return Response.json({ client_id: CIMD, client_name: "<b>Trusted Bank</b>", redirect_uris: [CALLBACK], token_endpoint_auth_method: "none", grant_types: ["authorization_code", "refresh_token"], response_types: ["code"] });
  } });
});
afterAll(() => idp.stop());

describe("public sign-up", () => {
  it("gives no session until the mailed link is opened", async () => {
    const visitor = new Visitor(idp);
    const signUp = await visitor.signUp("new@example.test");
    expect(signUp.status).toBe(200);
    expect(signUp.body.token).toBeNull();
    const early = await visitor.signIn("new@example.test");
    expect([early.status, early.body.code]).toEqual([403, "EMAIL_NOT_VERIFIED"]);
    expect((await visitor.open("/account")).headers.get("location")).toMatch(/^\/login/);
    expect(mailedLink(idp, "new@example.test")).toMatch(new RegExp(`^${idp.origin}/login\\?verify=`));
    expect((await visitor.confirm("new@example.test")).status).toBe(200);
    expect(await (await visitor.open("/account")).text()).toContain("new@example.test");
  });

  it("does not tell a stranger that an address has an account, and tells its owner by mail", async () => {
    await new Visitor(idp).join("owner@example.test");
    const attempt = await new Visitor(idp).signUp("owner@example.test", { password: "another-long-password" });
    expect([attempt.status, attempt.body.token]).toEqual([200, null]);
    expect(mailedLink(idp, "owner@example.test")).toBe(`${idp.origin}/forgot-password`);
    expect((await new Visitor(idp).signIn("owner@example.test", "another-long-password")).status).toBe(401);
  });

  it("a password reset proves the address and replaces a stranger's password", async () => {
    await new Visitor(idp).signUp("victim@example.test", { password: "strangers-password" });
    const owner = new Visitor(idp);
    expect((await owner.post("/request-password-reset", { email: "victim@example.test", redirectTo: "https://evil.test/" })).status).toBeLessThan(500);
    await owner.post("/request-password-reset", { email: "victim@example.test" });
    const link = mailedLink(idp, "victim@example.test");
    expect(link).toMatch(new RegExp(`^${idp.origin}/api/auth/reset-password/`));
    const target = new URL((await owner.open(link)).headers.get("location")!);
    expect(target.origin + target.pathname).toBe(`${idp.origin}/reset-password`);
    expect((await owner.post("/reset-password", { token: target.searchParams.get("token"), newPassword: PASSWORD })).status).toBe(200);
    expect((await owner.signIn("victim@example.test")).status).toBe(200);
    expect((await new Visitor(idp).signIn("victim@example.test", "strangers-password")).status).toBe(401);
  });
});

describe("a stranger who signs up with somebody's address first", () => {
  const STRANGER = "strangers-password";

  it("gains nothing when the owner opens the link", async () => {
    const email = "squatted@example.test";
    const stranger = new Visitor(idp), owner = new Visitor(idp);
    await stranger.signUp(email, { password: STRANGER });
    const link = mailedLink(idp, email);
    await owner.signUp(email); // Mails the way to a new password, not another verification link.
    expect(mailedLink(idp, email)).toBe(`${idp.origin}/forgot-password`);
    const verification = new URL(link).searchParams.get("verify")!;
    expect((await owner.open(link)).status).toBe(200);
    expect((await owner.open(`/api/auth/verify-email?token=${verification}`)).status).toBe(404);
    expect((await owner.signIn(email, PASSWORD, { verification })).status).toBe(401);
    const attempt = await stranger.signIn(email, STRANGER);
    expect([attempt.status, attempt.body.code]).toEqual([403, "EMAIL_NOT_VERIFIED"]);
  });

  it("cannot use a link of another address or a forged one", async () => {
    await new Visitor(idp).signUp("target@example.test", { password: STRANGER });
    await new Visitor(idp).signUp("attacker@example.test", { password: STRANGER });
    const own = new URL(mailedLink(idp, "attacker@example.test")).searchParams.get("verify")!;
    const [head, , signature] = own.split(".");
    const forged = [head, Buffer.from(JSON.stringify({ email: "target@example.test", exp: 9999999999 })).toString("base64url"), signature].join(".");
    for (const verification of [own, forged, "nonsense"]) {
      expect((await new Visitor(idp).signIn("target@example.test", STRANGER, { verification })).status).toBe(403);
    }
  });
});

describe("authorization", () => {
  let user: Visitor;
  beforeAll(async () => { user = new Visitor(idp); await user.join("user@example.test"); });

  it("publishes discovery for OpenID, OAuth and the protected resource", async () => {
    for (const path of ["/.well-known/openid-configuration", "/.well-known/oauth-authorization-server"]) {
      const metadata = await (await user.open(path)).json() as any;
      expect(metadata).toMatchObject({ issuer: idp.origin, code_challenge_methods_supported: ["S256"], client_id_metadata_document_supported: true });
    }
    expect(await (await user.open("/.well-known/oauth-protected-resource/mcp")).json()).toMatchObject({ resource: RESOURCE, authorization_servers: [idp.origin] });
  });

  it("issues a verifiable token for the requested resource after consent", async () => {
    const { client_id } = await user.register();
    const { status, body, callback, page } = await user.tokens({ client_id, scope: "openid notes:read offline_access", resource: RESOURCE });
    expect(status, JSON.stringify(body)).toBe(200);
    expect(callback.searchParams.get("iss")).toBe(idp.origin);
    expect(page).toContain("Read your notes");
    expect(page).not.toContain("Change your notes");
    const jwks = createLocalJWKSet(await (await user.open("/api/auth/jwks")).json() as any);
    const { payload, protectedHeader } = await jwtVerify(body.access_token, jwks, { issuer: idp.origin, audience: RESOURCE });
    expect(protectedHeader.alg).toBe("EdDSA");
    expect(payload.exp! - payload.iat!).toBe(600);
    expect(payload.scope).toBe("openid notes:read offline_access");
    const refreshed = await user.refresh(client_id, body.refresh_token, RESOURCE);
    expect(refreshed.status, JSON.stringify(refreshed.body)).toBe(200);
  });

  it("a password reset ends sessions, refresh tokens and consents, also of an unused code", async () => {
    const person = new Visitor(idp);
    await person.join("reset@example.test");
    const { client_id } = await person.register();
    const { body } = await person.tokens({ client_id, scope: "notes:read offline_access", resource: RESOURCE });
    const silent = await person.authorize({ client_id, scope: "notes:read offline_access", resource: RESOURCE });
    const code = silent.location.searchParams.get("code")!;
    expect(code).toBeTruthy(); // The stored consent is enough here.

    const owner = new Visitor(idp);
    await owner.post("/request-password-reset", { email: "reset@example.test" });
    const target = new URL((await owner.open(mailedLink(idp, "reset@example.test"))).headers.get("location")!);
    expect((await owner.post("/reset-password", { token: target.searchParams.get("token"), newPassword: "a-brand-new-password" })).status).toBe(200);

    const refreshed = await person.refresh(client_id, body.refresh_token, RESOURCE);
    expect([refreshed.status, refreshed.body.error]).toEqual([400, "invalid_grant"]);
    const redeemed = await person.post("/oauth2/token", new URLSearchParams({ grant_type: "authorization_code", client_id, code, code_verifier: silent.verifier, redirect_uri: CALLBACK, resource: RESOURCE }));
    expect(redeemed.status).toBe(400);
    expect((await person.open("/account")).status).toBe(302);
    expect((await owner.signIn("reset@example.test", "a-brand-new-password")).status).toBe(200);
    expect((await owner.authorize({ client_id, scope: "notes:read", resource: RESOURCE })).location.pathname).toBe("/consent");
  });

  it("disables a resource that is no longer configured", async () => {
    const removed = "https://removed.example.com/mcp";
    await idp.db.prepare('INSERT INTO "oauthResource" ("id", "identifier", "name") VALUES (?, ?, ?)').bind("removed", removed, "Removed").run();
    const { client_id } = await user.register();
    await idp.db.prepare('INSERT INTO "oauthClientResource" ("id", "clientId", "resourceId") VALUES (?, ?, ?)').bind("removed-link", client_id, removed).run();
    const { location } = await user.authorize({ client_id, scope: "openid notes:read", resource: removed });
    expect(location.searchParams.get("error")).toBe("invalid_target");
  });

  it("shows the host of a metadata client, never the name it gives itself", async () => {
    const { status, page } = await user.tokens({ client_id: CIMD, scope: "notes:read", resource: RESOURCE });
    expect(status).toBe(200);
    expect(page).toContain("agent.client.dev");
    expect(page).not.toContain("Trusted Bank");
    expect(fetched).toEqual([CIMD]);
  });

  it("refuses a tampered consent page", async () => {
    const { client_id } = await user.register();
    const { location } = await user.authorize({ client_id, scope: "notes:read", resource: RESOURCE });
    location.searchParams.set("scope", "notes:read notes:write");
    expect((await user.open(location.href)).status).toBe(400);
  });

  it("cannot widen a stored consent without asking", async () => {
    const { client_id } = await user.register();
    await user.tokens({ client_id, scope: "notes:read", resource: RESOURCE });
    const consent = await idp.db.prepare('SELECT "id" FROM "oauthConsent" WHERE "clientId" = ?').bind(client_id).first<{ id: string }>();
    const widened = await user.post("/oauth2/update-consent", { id: consent!.id, update: { scopes: ["notes:read", "notes:write"] } });
    expect([widened.status, widened.body.code]).toEqual([400, "CONSENT_SCOPE_EXPANSION_REQUIRES_AUTHORIZATION"]);
  });

  it("carries the authorization through sign-up and verification", async () => {
    const visitor = new Visitor(idp);
    const { client_id } = await visitor.register();
    const { location } = await visitor.authorize({ client_id, scope: "notes:read", resource: RESOURCE });
    expect(location.pathname).toBe("/login");
    expect(await (await visitor.open(location.href)).text()).toContain(`/sign-up?`);
    await visitor.signUp("late@example.test", { oauth_query: signedPart(location) });
    const back = new URL(mailedLink(idp, "late@example.test"));
    expect(signedPart(back)).toBe(signedPart(location));
    const resumed = await visitor.confirm("late@example.test", PASSWORD, { oauth_query: signedPart(back) });
    expect(new URL(resumed.body.url, idp.origin).pathname).toBe("/consent");
  });
});

describe("pages", () => {
  it("are static to scripts and styles from elsewhere", async () => {
    const response = await new Visitor(idp).open("/login?lang=%22%3E%3Cscript%3E");
    const policy = response.headers.get("content-security-policy")!;
    expect(policy).toContain("default-src 'none'");
    expect(policy).not.toContain("unsafe-inline");
    const page = await response.text();
    expect(page).toContain("<title>Sign in | Example ID</title>");
    expect(page.match(/<script/g)).toHaveLength(2);
  });
  it("answer 404 for an unknown path and 421 for another host", async () => {
    const visitor = new Visitor(idp);
    expect((await visitor.open("/nothing")).status).toBe(404);
    expect((await visitor.open("https://other.example.com/login")).status).toBe(421);
  });
});
