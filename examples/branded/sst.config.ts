/// <reference path="./.sst/platform/config.d.ts" />

export default $config({
  app(input) {
    return {
      name: "larch-id",
      home: "cloudflare",
      providers: { cloudflare: "6.15.0" },
      removal: input.stage === "production" ? "retain" : "remove",
      protect: input.stage === "production",
    };
  },
  async run() {
    const { IdentityProvider } = await import("sst-idp/sst");
    const { default: config } = await import("./idp.config");
    const id = new IdentityProvider("Id", {
      config,
      handler: "worker.ts",
      domain: $app.stage === "production" ? "id.larch.example" : `${$app.stage}.id.larch.example`,
      accountId: process.env.CLOUDFLARE_DEFAULT_ACCOUNT_ID!,
    });
    return { issuer: id.issuer, databaseId: id.database.databaseId };
  },
});
