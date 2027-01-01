import { randomBytes } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import { convertV4MiniflareOptions, Miniflare } from "miniflare";

const root = new URL("../", import.meta.url);
const path = relative => fileURLToPath(new URL(relative, root));

// Mail leaves the Worker as a request to this host, which only the harness answers.
const MAIL_HOST = "https://mail-sink.invalid/";

/** Bundles an example the way a deployment does and runs it on workerd with a real D1. */
export async function startExample(name, { origin = "https://id.example.com", env = {}, port, onMail, fetch: outbound } = {}) {
  const { outputFiles } = await build({
    stdin: {
      contents: `import config from "./idp.config.ts"; import { createIdpWorker } from "sst-idp/worker";
export default createIdpWorker(config, { mail: () => ({ send: mail => fetch(${JSON.stringify(MAIL_HOST)}, { method: "POST", body: JSON.stringify(mail) }) }) });`,
      resolveDir: path(`examples/${name}`), loader: "ts",
    },
    bundle: true, write: false, format: "esm", platform: "neutral", target: "es2023",
    conditions: ["workerd", "worker", "browser"], mainFields: ["module", "main"], external: ["node:*", "cloudflare:*"],
  });
  const mails = [];
  const mf = new Miniflare(convertV4MiniflareOptions({
    ...(port ? { port } : {}),
    modules: [{ type: "ESModule", path: "worker.js", contents: outputFiles[0].text }],
    compatibilityDate: "2026-11-24", compatibilityFlags: ["nodejs_compat", "global_fetch_strictly_public"],
    bindings: { IDP_ORIGIN: origin, BETTER_AUTH_SECRET: randomBytes(32).toString("hex"), ...env },
    d1Databases: ["DB"],
    outboundService: async request => {
      if (request.url === MAIL_HOST) {
        const mail = await request.json();
        mails.push(mail);
        onMail?.(mail);
        return new Response(null, { status: 204 });
      }
      return await outbound?.(request) ?? new Response("Unexpected outbound request", { status: 502 });
    },
  }));
  const db = await mf.getD1Database("DB");
  for (const file of readdirSync(path("migrations")).sort()) {
    const sql = readFileSync(path(`migrations/${file}`), "utf8").replace(/^--.*$/gm, "");
    for (const statement of sql.split(";").filter(part => part.trim())) await db.prepare(statement).run();
  }
  return { origin, mf, db, mails, stop: () => mf.dispose() };
}
