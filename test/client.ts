import { createHash, randomBytes } from "node:crypto";
import { request as httpRequest } from "node:http";
import { CoreHeaders } from "miniflare";
import { expect } from "vitest";
import type { Running } from "./harness.mjs";

export const CALLBACK = "https://client.test/callback";
export const PASSWORD = randomBytes(18).toString("base64url");

/** One visitor with a cookie jar and an IP address of their own. */
export class Visitor {
  private static count = 0;
  private readonly ip = `192.0.2.${++Visitor.count}`;
  private readonly cookies = new Map<string, string>();
  constructor(readonly idp: Running) {}

  private keep(headers: string[]) {
    for (const header of headers) {
      const [pair] = header.split(";");
      const [name] = pair.split("=", 1);
      if (/max-age=0/i.test(header)) this.cookies.delete(name); else this.cookies.set(name, pair.slice(name.length + 1));
    }
  }
  private headers(extra: Record<string, string>) {
    return { "CF-Connecting-IP": this.ip, Cookie: [...this.cookies].map(([name, value]) => `${name}=${value}`).join("; "), ...extra };
  }

  /** Opens an address like a browser does. fetch() cannot send Sec-Fetch-Mode: navigate. */
  async open(address: string): Promise<Response> {
    const url = new URL(address, this.idp.origin).href;
    const runtime = await this.idp.mf.ready;
    const response = await new Promise<Response>((resolve, reject) => {
      httpRequest(runtime, { headers: this.headers({ [CoreHeaders.ORIGINAL_URL]: url, "Sec-Fetch-Mode": "navigate", Accept: "text/html" }) }, incoming => {
        const chunks: Buffer[] = [];
        incoming.on("data", chunk => chunks.push(chunk)).on("error", reject).on("end", () => {
          const headers = new Headers();
          for (let i = 0; i < incoming.rawHeaders.length; i += 2) headers.append(incoming.rawHeaders[i], incoming.rawHeaders[i + 1]);
          const empty = [204, 304].includes(incoming.statusCode!);
          resolve(new Response(empty ? null : Buffer.concat(chunks), { status: incoming.statusCode, headers }));
        });
      }).on("error", reject).end();
    });
    this.keep(response.headers.getSetCookie());
    return response;
  }

  async post(path: string, body: unknown): Promise<{ status: number; body: any }> {
    const form = body instanceof URLSearchParams;
    const response = await this.idp.mf.dispatchFetch(this.idp.origin + "/api/auth" + path, {
      method: "POST", redirect: "manual", body: form ? body.toString() : JSON.stringify(body),
      headers: this.headers({ Origin: this.idp.origin, "Content-Type": form ? "application/x-www-form-urlencoded" : "application/json" }),
    });
    this.keep(response.headers.getSetCookie());
    const text = await response.text();
    return { status: response.status, body: text ? JSON.parse(text) : null };
  }

  signUp(email: string, extra = {}) { return this.post("/sign-up/email", { name: "Test Person", email, password: PASSWORD, ...extra }); }
  signIn(email: string, password = PASSWORD, extra = {}) { return this.post("/sign-in/email", { email, password, ...extra }); }

  /** Signs up and opens the link from the verification mail. */
  async join(email: string) {
    expect((await this.signUp(email)).status).toBe(200);
    expect((await this.confirm(email)).status).toBe(200);
  }

  /** Opens the mailed verification link and signs in there. */
  async confirm(email: string, password = PASSWORD, extra = {}) {
    const link = new URL(mailedLink(this.idp, email));
    expect((await this.open(link.href)).status).toBe(200);
    return this.signIn(email, password, { verification: link.searchParams.get("verify"), ...extra });
  }

  refresh(client_id: string, refresh_token: string, resource: string) {
    return this.post("/oauth2/token", new URLSearchParams({ grant_type: "refresh_token", client_id, refresh_token, resource }));
  }

  /** Registers a client the way an application does, without the visitor's session. */
  async register(extra = {}): Promise<Record<string, any>> {
    const { status, body } = await new Visitor(this.idp).post("/oauth2/register", {
      client_name: "Test client", redirect_uris: [CALLBACK], token_endpoint_auth_method: "none",
      grant_types: ["authorization_code", "refresh_token"], response_types: ["code"], ...extra,
    });
    expect(status, JSON.stringify(body)).toBe(201);
    return body;
  }

  /** Starts an authorization and returns where the provider sends the browser. */
  async authorize(params: Record<string, string>) {
    const verifier = randomBytes(48).toString("base64url");
    const query = new URLSearchParams({
      response_type: "code", redirect_uri: CALLBACK, state: "state-1",
      code_challenge: createHash("sha256").update(verifier).digest("base64url"), code_challenge_method: "S256", ...params,
    });
    const response = await this.open(`/api/auth/oauth2/authorize?${query}`);
    return { status: response.status, location: new URL(response.headers.get("location") ?? "about:blank", this.idp.origin), verifier };
  }

  /** The whole code flow including consent. Returns the token response. */
  async tokens(params: Record<string, string>) {
    const { location, verifier } = await this.authorize(params);
    expect(location.pathname, location.href).toBe("/consent");
    const page = await this.open(location.href);
    const consent = await this.post("/oauth2/consent", { accept: true, oauth_query: signedPart(location) });
    expect(consent.status, JSON.stringify(consent.body)).toBe(200);
    const callback = new URL(consent.body.url);
    const code = callback.searchParams.get("code");
    expect(code, callback.href).toBeTruthy();
    const token = await this.post("/oauth2/token", new URLSearchParams({
      grant_type: "authorization_code", client_id: params.client_id, code: code!, code_verifier: verifier,
      redirect_uri: params.redirect_uri ?? CALLBACK, resource: params.resource,
    }));
    return { ...token, callback, page: await page.text() };
  }
}

export function signedPart(url: URL): string {
  const names = new Set(["sig", "ba_param", ...url.searchParams.getAll("ba_param")]);
  return new URLSearchParams([...url.searchParams].filter(([name]) => names.has(name))).toString();
}

export function mailedLink(idp: Running, to: string): string {
  const mail = idp.mails.filter(item => item.to === to).at(-1);
  expect(mail, `mail for ${to}`).toBeDefined();
  return /https?:\/\/\S+/.exec(mail!.text)![0];
}
