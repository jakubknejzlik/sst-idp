// Runs an example locally on http://localhost:8787 with an in-memory database.
// Mail is printed to this terminal instead of being sent.
//   npm run dev:example -- branded
import { startExample } from "../test/harness.mjs";

const name = process.argv[2] ?? "minimal";
const idp = await startExample(name, {
  port: 8787, origin: "http://localhost:8787",
  env: { ALLOWED_EMAILS: "you@example.com" },
  onMail: mail => console.log(`\nTo: ${mail.to}\nSubject: ${mail.subject}\n\n${mail.text}\n`),
});
console.log(`${name}: ${idp.origin}/login`);
