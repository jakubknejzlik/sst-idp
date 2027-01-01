import { parseSender, type ResolvedIdpConfig } from "./config.js";

// SST adds its globals to every file it bundles for sst.config.ts, this one included.
// They are typed loosely here because their real types exist only inside an SST project.
declare const sst: any;
declare const cloudflare: any;
declare const $output: (value: unknown) => { apply<T>(callback: (value: any) => T): unknown };

export interface IdentityProviderArgs {
  /** The same object that the Worker entry passes to createIdpWorker. */
  config: ResolvedIdpConfig;
  /** Path of the Worker entry, which has `export default createIdpWorker(config)`. */
  handler: string;
  /**
   * Hostname in a zone of this Cloudflare account, for example `id.example.com`.
   * Previews can use a workers.dev address instead; its subdomain is the account's.
   */
  domain: string | { workersDev: { scriptName: string; subdomain: string } };
  /** Cloudflare account ID. */
  accountId: string;
  /** Defaults to SST secrets named after the component, for example `IdAuthSecret`. */
  secrets?: {
    authSecret?: unknown;
    allowedEmails?: unknown;
    googleClientId?: unknown;
    googleClientSecret?: unknown;
  };
  transform?: {
    /** Receives the SST Worker arguments just before the Worker is created. */
    worker?: (args: Record<string, any>) => void;
  };
}

/** D1 database and Worker of one identity provider on Cloudflare. */
export class IdentityProvider {
  readonly issuer: string;
  readonly database: any;
  readonly worker: any;

  constructor(name: string, args: IdentityProviderArgs) {
    const { config, accountId, domain } = args;
    const preview = typeof domain === "string" ? undefined : domain.workersDev;
    const hostname = typeof domain === "string" ? domain : `${domain.workersDev.scriptName}.${domain.workersDev.subdomain}.workers.dev`;
    if (!/^(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$/.test(hostname)) throw new Error(`sst-idp: ${hostname} is not a hostname`);
    this.issuer = `https://${hostname}`;

    const secret = (given: unknown, suffix: string, placeholder?: string) => given ?? new sst.Secret(`${name}${suffix}`, placeholder).value;
    const google = config.login.google.enabled;
    const secrets = {
      BETTER_AUTH_SECRET: secret(args.secrets?.authSecret, "AuthSecret"),
      ...(config.access.mode === "allowlist" ? { ALLOWED_EMAILS: secret(args.secrets?.allowedEmails, "AllowedEmails", config.access.domains?.length ? "" : undefined) } : {}),
      // Empty until the Google client exists. The button stays hidden meanwhile.
      ...(google ? {
        GOOGLE_CLIENT_ID: secret(args.secrets?.googleClientId, "GoogleClientId", ""),
        GOOGLE_CLIENT_SECRET: secret(args.secrets?.googleClientSecret, "GoogleClientSecret", ""),
      } : {}),
    };

    this.database = new sst.cloudflare.D1(`${name}Database`, { accountId });
    const workerArgs: Record<string, any> = {
      accountId,
      handler: args.handler,
      domain: preview ? undefined : hostname,
      url: Boolean(preview),
      compatibility: { date: "2026-11-24", flags: ["nodejs_compat", "global_fetch_strictly_public"] },
      build: { esbuild: { conditions: ["workerd", "worker", "browser"], mainFields: ["module", "main"] } },
      environment: { IDP_ORIGIN: this.issuer },
      transform: { worker: (script: Record<string, any>) => {
        if (preview) script.scriptName = preview.scriptName;
        // Invocation logs would store request URLs, which carry authorization codes.
        script.observability = { enabled: true, headSamplingRate: 1, logs: { enabled: true, invocationLogs: false, headSamplingRate: 1 } };
        // `environment` would upload the secrets as plain text.
        script.bindings = $output({ existing: script.bindings, secrets, databaseId: this.database.databaseId }).apply(({ existing, secrets, databaseId }) => [
          ...(existing ?? []),
          { type: "d1", name: "DB", id: databaseId },
          ...Object.entries(secrets as Record<string, string>).filter(([, text]) => text).map(([name, text]) => ({ type: "secret_text", name, text })),
          ...(config.email ? [{ type: "send_email", name: "EMAIL", allowedSenderAddresses: [parseSender(config.email.from).email] }] : []),
        ]);
      } },
    };
    args.transform?.worker?.(workerArgs);
    this.worker = new sst.cloudflare.Worker(`${name}Worker`, workerArgs);
    // `url: false` turns off the workers.dev address but leaves version previews on.
    new cloudflare.WorkersScriptSubdomain(`${name}Subdomain`, {
      accountId, scriptName: this.worker.nodes.worker.scriptName, enabled: Boolean(preview), previewsEnabled: false,
    }, { dependsOn: [this.worker] });
  }
}
