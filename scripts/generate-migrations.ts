import { readFileSync, writeFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { getMigrations } from "better-auth/db/migration";
import { authOptions } from "../src/auth.js";
import { createCimdPlugin } from "../src/cimd.js";
import type { IdpEnv } from "../src/env.js";
import config from "../examples/minimal/idp.config.js";

// Applied files never change: a schema change after an upgrade gets its own new file.
// Without --write this only checks that the files give exactly the schema the code needs.
const steps = [
  { file: "0001_better_auth.sql", without: ["passkey"] },
  { file: "0002_passkey.sql", without: [] as string[] },
];
const database = new DatabaseSync(":memory:");
const env = { IDP_ORIGIN: "https://id.example.com", BETTER_AUTH_SECRET: "migration-generator-only-not-a-secret", DB: database } as unknown as IdpEnv;
const options = authOptions(config, env, { cimdPlugin: createCimdPlugin(config) });
const write = process.argv.includes("--write");

for (const { file, without } of steps) {
  const path = new URL(`../migrations/${file}`, import.meta.url);
  if (write) {
    const plugins = options.plugins.filter(plugin => !without.includes(plugin.id));
    const migration = await getMigrations({ ...options, plugins, database } as never);
    writeFileSync(path, `-- Generated from the Better Auth options; do not edit by hand.\n${await migration.compileMigrations()}\n`);
  }
  database.exec(readFileSync(path, "utf8"));
}
const rest = await getMigrations({ ...options, database } as never);
const missing = (await rest.compileMigrations()).replace(/;/g, "").trim();
if (missing) throw new Error(`The migrations do not match the schema:\n${missing}`);
console.log(`Schema matches ${steps.length} migrations`);
