/**
 * Canonical serialization + SHA-256 sealing for clinical documents.
 * Recursively key-sorted, then JSON-encoded. JSON's own encoding keeps
 * `1`, `"1"` and `true` distinguishable, which is all the sealed payload
 * needs: every field it carries (see sealDocument) is a string.
 *
 * Deliberately NOT a general-purpose type-tagged encoder — it does not
 * distinguish `1` from `1.0`, and it carries no format-version stamp. If
 * a non-string field ever enters the sealed payload, both become real
 * gaps and this encoder has to be versioned before that happens, since
 * changing it silently would re-hash every already-sealed document.
 */

type Json = null | boolean | number | string | Json[] | { [k: string]: Json };

function canonicalize(value: Json): Json {
  if (value === null || typeof value !== "object") return value;
  if (Array.isArray(value)) return value.map(canonicalize);
  const sorted: { [k: string]: Json } = {};
  for (const key of Object.keys(value).sort()) {
    sorted[key] = canonicalize((value as Record<string, Json>)[key]);
  }
  return sorted;
}

export function canonicalStringify(value: Json): string {
  return JSON.stringify(canonicalize(value));
}

export async function sha256Hex(input: string): Promise<string> {
  const bytes = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export async function sealDocument(content: {
  kind: string;
  authorId: string;
  createdAt: string;
  content: string;
}): Promise<string> {
  return sha256Hex(canonicalStringify(content));
}
