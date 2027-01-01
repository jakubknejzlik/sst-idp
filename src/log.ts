// Redacting diagnostics for persisted Workers logs. Never emit passwords, bearer
// tokens, authorization codes, authorization URLs (query strings) or emails.
const MAX = 4000;

export function redact(text: string, secrets: readonly (string | undefined)[] = []): string {
  for (const secret of secrets) {
    if (!secret?.trim()) continue;
    for (const encoded of [secret, JSON.stringify(secret).slice(1, -1), encodeURIComponent(secret)]) {
      text = text.split(encoded).join("[redacted]");
    }
  }
  return text
    .replace(/https?:\/\/[^\s"'<>]*\/(?:request-password-reset|reset-password|verify-email)(?:[/?#][^\s"'<>]*)?/gi, "[mail-link]")
    .replace(/(reset-password[/:])[^\s/"'<>?#\\]+/gi, "$1[redacted]")
    .replace(/\b(https?:\/\/[^\s"'<>?#]+)[?#][^\s"'<>]*/gi, "$1?[redacted]")
    .replace(/(^|[\s"'(=])\/[^\s"'<>?]*\?[^\s"'<>]*/g, (_m, p) => `${p}[path?redacted]`)
    .replace(/\b(bearer|basic)\s+[^\s"',]+/gi, "$1 [redacted]")
    .replace(/("?(?:newPassword|confirmPassword|password|token|access_token|refresh_token|id_token|code|code_verifier|client_secret|clientId|clientSecret|GOOGLE_CLIENT_ID|GOOGLE_CLIENT_SECRET|secret|authorization|cookie|state|text|html|body)"?\s*[:=]\s*)("(?:\\.|[^"\\])*"|[^\s,}&]+)/gi, "$1[redacted]")
    .replace(/[^\s"'<>@]+@[^\s"'<>@]+\.[a-z]{2,}/gi, "[email]")
    .replace(/\b[A-Za-z0-9_\-]{24,}(?:\.[A-Za-z0-9_\-]{8,}){0,2}\b/g, "[redacted]")
    .slice(0, MAX);
}

function describe(value: unknown, secrets: readonly (string | undefined)[] = []): unknown {
  if (value instanceof Error) return { name: value.name, message: redact(value.message, secrets), stack: value.stack ? redact(value.stack, secrets) : undefined };
  if (typeof value === "string") return redact(value, secrets);
  try { return redact(JSON.stringify(value) ?? String(value), secrets); } catch { return "[unserializable]"; }
}

const sensitiveKey = /^(?:newPassword|confirmPassword|password|token|access_token|refresh_token|id_token|code|code_verifier|client_secret|clientId|clientSecret|GOOGLE_CLIENT_ID|GOOGLE_CLIENT_SECRET|secret|authorization|cookie|state|text|html|body|mail)$/i;

export function logError(fields: Record<string, unknown>, error?: unknown, secrets: readonly (string | undefined)[] = []) {
  const safe: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(fields)) {
    safe[k] = k === "errorId" && typeof v === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(v)
      ? v : sensitiveKey.test(k) ? "[redacted]" : describe(v, secrets);
  }
  if (error !== undefined) safe.error = describe(error, secrets);
  console.error(JSON.stringify(safe));
}

// Request-local secret list: never retain credentials in a module registry.
export function createAuthLogger(secrets: readonly (string | undefined)[] = []) { return {
  level: "warn" as const,
  log(level: "debug" | "info" | "warn" | "error", message: string, ...args: unknown[]) {
    const line = JSON.stringify({ source: "better-auth", level, message: redact(String(message), secrets), args: args.map(value => describe(value, secrets)) });
    if (level === "error") console.error(line); else console.warn(line);
  },
}; }
