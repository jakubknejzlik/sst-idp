import type { AuthContext } from "better-auth";

/**
 * Ends everything an account has open: sessions, codes (they need their session),
 * refresh tokens, opaque access tokens and consents. Signed access tokens cannot be
 * called back and run out by themselves. Passkeys and the password stay.
 */
export async function revokeAccess(db: D1Database, userId: string): Promise<void> {
  // One transaction, sessions first: nothing new can be issued between the steps.
  await db.batch(["session", "oauthAccessToken", "oauthRefreshToken", "oauthConsent"]
    .map(table => db.prepare(`DELETE FROM "${table}" WHERE "userId" = ?`).bind(userId)));
}

/**
 * Makes an account outside the policy invisible to Better Auth and its plugins. They
 * all find the owner of a session, code or token through these two lookups, so one
 * check covers them, including endpoints added later. What is left open is revoked
 * on the first attempt to use it.
 */
export function guardAccess(internalAdapter: AuthContext["internalAdapter"], db: D1Database, isAllowed: (email: string) => boolean): void {
  const { findSession, findUserById } = internalAdapter;
  internalAdapter.findSession = async token => {
    const found = await findSession(token);
    if (!found || isAllowed(found.user.email)) return found;
    await revokeAccess(db, found.user.id);
    return null;
  };
  internalAdapter.findUserById = async id => {
    const user = await findUserById(id);
    if (!user || isAllowed(user.email)) return user;
    await revokeAccess(db, user.id);
    return null;
  };
}
