import { sealDocument } from "./canonical";
import type { ClinicalDocument, TranslationSentence } from "./types";

/**
 * Read-side verification.
 *
 * PUENTE has no server, so every guarantee it makes is produced by a
 * client and consumed by a client. Red team round 1 found the pattern
 * that follows from that: the verbatim-span rule ran only in the
 * client that *generated* a translation, and the seal was computed only
 * by the client that *wrote* a document — while the reader re-checked
 * neither. A treating professional calling Firestore directly could
 * therefore store a translation citing a span that appears nowhere in
 * the source, and the patient was shown it in the ordinary citation
 * style with no warning.
 *
 * Firestore rules cannot close this: they have no hash primitive and no
 * way to compare a field against another document's substring. So the
 * check belongs where the claim is consumed. Everything here is
 * recomputed from data the reader already holds.
 */

/** A span must appear in the source verbatim and exactly once — the same
 *  rule `traceableDraft.ts` applies at generation time, re-applied here
 *  because the writer's word is not evidence. */
export function spanIsGrounded(span: string, source: string): boolean {
  if (!span) return false;
  const first = source.indexOf(span);
  return first >= 0 && first === source.lastIndexOf(span);
}

export type SentenceVerdict =
  | "abstained"
  | "grounded"
  /** Claims a source span that is absent from the document, or ambiguous
   *  because it occurs more than once. The citation is not trustworthy. */
  | "ungrounded";

export function verifySentence(
  sentence: TranslationSentence,
  source: string,
): SentenceVerdict {
  if (sentence.unjustified) return "abstained";
  if (!sentence.sourceSpan) return "ungrounded";
  return spanIsGrounded(sentence.sourceSpan, source) ? "grounded" : "ungrounded";
}

/**
 * Recomputes a document's seal from its own fields. A mismatch means the
 * stored digest does not describe the stored content — the record UI
 * labels every document "sealed", so it owes the reader this check
 * rather than printing a digest nobody verified.
 */
export async function documentSealIsValid(document: ClinicalDocument): Promise<boolean> {
  if (typeof document.content !== "string" || typeof document.sha256 !== "string") return false;
  const recomputed = await sealDocument({
    kind: document.kind,
    authorId: document.authorId,
    createdAt: document.createdAt,
    content: document.content,
  });
  return recomputed === document.sha256;
}
