import type { Miniflare } from "miniflare";
import type { Mail } from "../src/mail.js";
export interface Running { origin: string; mf: Miniflare; db: D1Database; mails: Mail[]; stop(): Promise<void> }
export function startExample(name: string, options?: {
  origin?: string; env?: Record<string, string>; port?: number; onMail?: (mail: Mail) => void;
  fetch?: (request: Request) => Promise<Response | undefined> | Response | undefined;
}): Promise<Running>;
