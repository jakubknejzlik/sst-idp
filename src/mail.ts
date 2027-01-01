import { parseSender, type Lang, type ResolvedIdpConfig } from "./config.js";
import { logError } from "./log.js";
import { html } from "./ui/html.js";
import { messagesFor } from "./ui/messages.js";

export interface Mail {
  from: { name: string; email: string };
  to: string;
  subject: string;
  text: string;
  html: string;
}
export interface MailTransport { send(mail: Mail): Promise<unknown> }
export type MailKind = "verify" | "reset" | "existing";

/** Delivery failures are logged without the address, the link or the provider's message. */
export async function sendMail(transport: MailTransport | undefined, config: ResolvedIdpConfig, kind: MailKind, lang: Lang, to: string, url: string): Promise<void> {
  try {
    if (!transport || !config.email) throw new Error("Mail is not configured");
    const t = messagesFor(config, lang);
    const [subject, body, action] = ({
      verify: [t.mailVerifySubject, t.mailVerifyBody, t.mailVerifyAction],
      reset: [t.mailResetSubject, t.mailResetBody, t.mailResetAction],
      existing: [t.mailExistingSubject, t.mailExistingBody, t.mailExistingAction],
    } as const)[kind];
    await transport.send({
      from: parseSender(config.email.from), to, subject,
      text: `${body}\n\n${url}\n\n${t.mailIgnore}`,
      html: html`<h1>${config.brand.name}</h1><p>${body}</p><p><a href="${url}">${action}</a></p><p>${t.mailIgnore}</p>`.toString(),
    });
  } catch {
    logError({ event: "mail_failed", kind, errorId: crypto.randomUUID() });
  }
}
