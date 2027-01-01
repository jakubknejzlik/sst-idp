import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { IdentityProvider } from "../src/sst.js";
import minimal from "../examples/minimal/idp.config.js";
import branded from "../examples/branded/idp.config.js";

// Stand-ins for the globals that SST adds while it bundles sst.config.ts.
const created: { kind: string; name: string; args: any }[] = [];
function resource(kind: string, outputs: object) {
  return class { constructor(name: string, args: any) { created.push({ kind, name, args }); Object.assign(this, outputs); } };
}
beforeEach(() => {
  created.length = 0;
  vi.stubGlobal("sst", {
    Secret: class { value: string; constructor(name: string, placeholder?: string) { created.push({ kind: "Secret", name, args: placeholder }); this.value = placeholder ?? `value of ${name}`; } },
    cloudflare: { D1: resource("D1", { databaseId: "db-1" }), Worker: resource("Worker", { nodes: { worker: { scriptName: "script-1" } } }) },
  });
  vi.stubGlobal("cloudflare", { WorkersScriptSubdomain: resource("Subdomain", {}) });
  vi.stubGlobal("$output", (value: unknown) => ({ apply: (callback: (value: any) => unknown) => callback(value) }));
});
afterEach(() => vi.unstubAllGlobals());

function script() {
  const args = created.find(({ kind }) => kind === "Worker")!.args;
  const worker: Record<string, any> = { bindings: [{ type: "plain_text", name: "IDP_ORIGIN" }] };
  args.transform.worker(worker);
  return { args, worker };
}

it("keeps secrets out of plain variables and request URLs out of logs", () => {
  const id = new IdentityProvider("Id", { config: minimal, handler: "worker.ts", domain: "id.example.com", accountId: "acc" });
  const { args, worker } = script();
  expect(id.issuer).toBe("https://id.example.com");
  expect(args).toMatchObject({ domain: "id.example.com", url: false, environment: { IDP_ORIGIN: "https://id.example.com" } });
  expect(Object.keys(args.environment)).toEqual(["IDP_ORIGIN"]);
  expect(worker.bindings).toEqual([
    { type: "plain_text", name: "IDP_ORIGIN" },
    { type: "d1", name: "DB", id: "db-1" },
    { type: "secret_text", name: "BETTER_AUTH_SECRET", text: "value of IdAuthSecret" },
    { type: "send_email", name: "EMAIL", allowedSenderAddresses: ["no-reply@id.example.com"] },
  ]);
  expect(worker.observability.logs.invocationLogs).toBe(false);
  expect(created.at(-1)).toMatchObject({ kind: "Subdomain", args: { enabled: false, previewsEnabled: false } });
});

it("uses given secrets, omits empty ones and supports a workers.dev preview", () => {
  const id = new IdentityProvider("Id", {
    config: branded, handler: "worker.ts", accountId: "acc", secrets: { authSecret: "given" },
    domain: { workersDev: { scriptName: "larch-pr-1", subdomain: "account" } },
  });
  const { args, worker } = script();
  expect(id.issuer).toBe("https://larch-pr-1.account.workers.dev");
  expect(args).toMatchObject({ domain: undefined, url: true });
  expect(worker.scriptName).toBe("larch-pr-1");
  expect(worker.bindings.filter((binding: any) => binding.type === "secret_text")).toEqual([{ type: "secret_text", name: "BETTER_AUTH_SECRET", text: "given" }]);
  expect(created.at(-1)).toMatchObject({ kind: "Subdomain", args: { enabled: true } });
});
