import { verifyGoogleIdToken, type GoogleProfile } from "better-auth/social-providers";
import type { ResolvedIdpConfig } from "./config.js";
import type { IdpEnv } from "./env.js";

const usable = (value: string | undefined): value is string =>
  typeof value === "string" && value.trim().length > 0 && !/[\u0000-\u001f\u007f-\u009f]/u.test(value);

/** One gate for the provider, the button and the public list of sign-in methods. */
export function isGoogleEnabled(config: ResolvedIdpConfig, env: IdpEnv): boolean {
  return config.login.google.enabled && usable(env.GOOGLE_CLIENT_ID) && usable(env.GOOGLE_CLIENT_SECRET);
}

export function googleProvider(config: ResolvedIdpConfig, env: IdpEnv) {
  if (!isGoogleEnabled(config, env)) return {};
  return { google: {
    clientId: env.GOOGLE_CLIENT_ID!,
    clientSecret: env.GOOGLE_CLIENT_SECRET!,
    disableSignUp: !config.login.google.signup,
    disableIdTokenSignIn: true,
    disableDefaultScope: true,
    scope: ["openid", "email", "profile"],
    prompt: "select_account" as const,
    accessType: "online" as const,
    includeGrantedScopes: false,
    // The default only decodes the ID token. Verify it before trusting a claim.
    getUserInfo: async (tokens: { idToken?: string }) => {
      if (!tokens.idToken) return null;
      const profile = await verifyGoogleIdToken({ token: tokens.idToken, audience: env.GOOGLE_CLIENT_ID! });
      if (!profile || profile.email_verified !== true || typeof profile.email !== "string" || typeof profile.sub !== "string") return null;
      return {
        user: {
          email: profile.email, emailVerified: true,
          name: typeof profile.name === "string" ? profile.name : "",
          image: typeof profile.picture === "string" ? profile.picture : undefined,
        },
        data: profile as unknown as GoogleProfile,
      };
    },
  } };
}
