import { defineIdp } from "sst-idp";

const logoSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 172 36" role="img">
<path d="M4 30 18 5l14 25z" fill="#1d6b57"/><circle cx="25" cy="10" r="6" fill="#e0913a"/>
<text x="44" y="26" font-family="Georgia, serif" font-size="23" fill="#1d6b57">Larch ID</text></svg>`;

/**
 * A fictional company with its own look, two languages, an allowlist, two resources and
 * RS256 tokens. Every option here is optional unless examples/minimal has it too.
 */
export default defineIdp({
  brand: {
    name: "Larch ID",
    logoSvg,
    colors: {
      background: "#f4f0e6", surface: "#fffdf8", text: "#22312c", muted: "#66716b",
      border: "#d8d0bd", accent: "#1d6b57", accentText: "#ffffff", danger: "#a63a24",
    },
    radius: 4,
    fontFamily: "Georgia, 'Times New Roman', serif",
    supportEmail: "help@larch.example",
    legal: { terms: "https://larch.example/terms", privacy: "https://larch.example/privacy" },
    notice: { en: "For the people of Larch and their guests.", cs: "Pro lidi z Larch a jejich hosty." },
  },
  locales: ["en", "cs"],
  messages: { en: { signInTitle: "Welcome back" } },
  // Everybody at the domain, and the single guests listed in the ALLOWED_EMAILS secret.
  access: { mode: "allowlist", domains: ["larch.example"] },
  login: {
    password: { minLength: 14 },
    google: { enabled: true },
    passkeys: true,
  },
  email: { from: "Larch ID <no-reply@id.larch.example>" },
  resources: [
    {
      id: "https://mcp.larch.example/mcp",
      name: "Larch assistant tools",
      scopes: [
        { id: "trees:read", description: { en: "See your trees", cs: "Vidět vaše stromy" } },
        { id: "trees:write", description: { en: "Plant and edit trees", cs: "Sázet a upravovat stromy" } },
        // A client gets this one only when it asks for it by name.
        { id: "trees:fell", description: { en: "Cut trees down for good", cs: "Natrvalo kácet stromy" }, default: false },
      ],
    },
    {
      id: "urn:larch:api",
      name: "Larch API",
      scopes: [{ id: "api:use", description: { en: "Act for you in the Larch application", cs: "Jednat za vás v aplikaci Larch" }, default: false }],
      accessTokenTtlSeconds: 3600,
    },
  ],
  // Some gateways cannot verify EdDSA.
  tokens: { signingAlgorithm: "RS256" },
  clients: { refusedMetadataDomains: ["larch.example"] },
});
