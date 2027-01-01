import { cimd, validateClientIdUrl } from "@better-auth/cimd";
import type { ResolvedIdpConfig } from "./config.js";

// Any public client may use a Client ID Metadata Document. Workers cannot pin DNS,
// so a public name that resolves to an internal address is not detected here.
// Everything a URL alone can reveal is refused before any request.
const REFUSED_DOMAINS = [
  // IANA special-use names (https://www.iana.org/assignments/special-use-domain-names/).
  "alt", "arpa", "example", "example.com", "example.net", "example.org", "invalid", "local", "localhost", "onion", "test",
  // Reserved or conventional private-network suffixes that never resolve publicly.
  "corp", "home", "internal", "intranet", "lan", "localdomain", "private",
];

export function isAllowedMetadataUrl(value: string, refused: readonly string[] = []): boolean {
  // HTTPS, no credentials, fragment or dot segments.
  if (validateClientIdUrl(value) !== null) return false;
  const url = new URL(value);
  // The URL parser already lowercased, punycoded and canonicalized IPv4 forms.
  const host = url.hostname.replace(/\.+$/, "");
  if (url.port !== "" || host.startsWith("[") || /^\d+(?:\.\d+){3}$/.test(host)) return false;
  // A single label is only resolvable inside a private network.
  if (!host.includes(".")) return false;
  return ![...REFUSED_DOMAINS, ...refused].some(domain => host === domain || host.endsWith("." + domain));
}

export function metadataFetch(refused: readonly string[] = []): typeof fetch {
  return async (input, init) => {
    const request = input instanceof Request ? input : undefined;
    const value = request?.url ?? String(input);
    // Also covers a client's JWKS, which does not pass through the client ID policy.
    if (!isAllowedMetadataUrl(value, refused)) throw new Error("Client metadata must be on a public HTTPS URL");
    const method = init?.method ?? request?.method ?? "GET";
    if (!["GET", "HEAD"].includes(method)) throw new Error("Client metadata is only read with GET or HEAD");
    const response = await fetch(new URL(value), {
      ...init, method, headers: init?.headers ?? request?.headers, signal: init?.signal ?? request?.signal, redirect: "manual",
    });
    if (response.status >= 300 && response.status < 400 && response.status !== 304) {
      await response.body?.cancel();
      throw new Error("Client metadata must not redirect");
    }
    return response;
  };
}

/**
 * The plugin keeps its fetch limits and document cache in the instance, so one
 * instance has to be shared by all requests of a Worker isolate.
 */
export function createCimdPlugin(config: ResolvedIdpConfig, transport?: typeof fetch) {
  const refused = config.clients.refusedMetadataDomains;
  return cimd({
    metadataProfile: "mcp-2026-07-28",
    fetchClientMetadataResource: transport ?? metadataFetch(refused),
    isMetadataDocumentUrlAllowed: url => isAllowedMetadataUrl(url, refused),
  });
}
