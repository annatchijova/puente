"use client";

import { useState, type ChangeEvent, type FormEvent } from "react";
import { addDocument } from "@/lib/documents";
import { extractPdfText, PDF_FAILURE_MESSAGES } from "@/lib/pdfText";
import CollapsibleSection from "@/components/ui/CollapsibleSection";
import StatusBadge from "@/components/ui/StatusBadge";
import type { DocumentKind } from "@/lib/types";

const KIND_LABELS: Record<DocumentKind, string> = {
  order: "Order",
  result: "Result",
  report: "Report",
};

export const MAX_CONTENT_LENGTH = 20_000;

/**
 * Past this, on-device inference will not have the context window for the
 * whole document and the SDK falls back to the cloud. Not an error — the
 * professional just deserves to know before sealing, since the hybrid
 * path is the difference between the text staying on the machine and
 * going to the Gemini Developer API.
 */
const ON_DEVICE_COMFORT_LENGTH = 4_000;

/**
 * The only way a document enters the shared record. Professional-only —
 * a patient never authors one (enforced by firestore.rules, not just this
 * form). Sealing (hash + authorship + timestamp) happens before the write,
 * in lib/documents.ts, the same way scripts/seed.ts seals fictional ones.
 *
 * A PDF may be used to *fill* the textarea, never to bypass it: the
 * extracted text lands in the field, the professional reads and corrects
 * it, and what gets sealed is what they approved. PDF text layers lose
 * table structure routinely and a lab report is mostly tables, so an
 * unreviewed transcription has no business being sealed as the original.
 */
export default function DocumentUpload({ patientId, uid }: { patientId: string; uid: string }) {
  const [kind, setKind] = useState<DocumentKind>("result");
  const [content, setContent] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [extracting, setExtracting] = useState(false);
  const [extractNote, setExtractNote] = useState("");

  async function onFileChosen(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    // Let the same file be chosen again after a failure.
    event.target.value = "";
    if (!file) return;

    setExtracting(true);
    setExtractNote("");
    setError("");
    try {
      const result = await extractPdfText(file);
      if (!result.ok) {
        setError(PDF_FAILURE_MESSAGES[result.reason]);
        return;
      }
      const truncated = result.text.length > MAX_CONTENT_LENGTH;
      setContent(truncated ? result.text.slice(0, MAX_CONTENT_LENGTH) : result.text);
      setExtractNote(
        `Extracted ${result.text.length.toLocaleString()} characters from ${result.pages} page${result.pages === 1 ? "" : "s"}.` +
          (truncated ? ` Truncated to ${MAX_CONTENT_LENGTH.toLocaleString()}.` : "") +
          " Read it before sealing — extraction loses table layout and reading order.",
      );
    } finally {
      setExtracting(false);
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!content.trim()) return;
    setPending(true);
    setError("");
    addDocument(patientId, uid, kind, content.trim())
      .then(() => {
        setContent("");
        setExtractNote("");
      })
      .catch((err) => setError(err instanceof Error ? err.message : "Could not save this document."))
      .finally(() => setPending(false));
  }

  const busy = pending || extracting;

  return (
    <CollapsibleSection summary="Add a document">
      <form onSubmit={submit} className="space-y-3 text-sm">
        <p className="text-foreground/60">
          Sealed (hashed, authored, timestamped) the moment it&apos;s saved — never
          editable afterward.
        </p>

        <label className="flex flex-col gap-1">
          Kind
          <select
            className="rounded-lg border border-border bg-surface p-2"
            value={kind}
            onChange={(event) => setKind(event.target.value as DocumentKind)}
            disabled={busy}
          >
            {(Object.keys(KIND_LABELS) as DocumentKind[]).map((k) => (
              <option key={k} value={k}>{KIND_LABELS[k]}</option>
            ))}
          </select>
        </label>

        <div className="space-y-1">
          <label className="flex flex-col gap-1">
            Fill from a PDF <span className="text-foreground/60">(optional)</span>
            <input
              type="file"
              accept="application/pdf,.pdf"
              onChange={(event) => void onFileChosen(event)}
              disabled={busy}
              className="rounded-lg border border-border bg-surface p-2 file:mr-2 file:rounded file:border-0 file:bg-accent file:px-2 file:py-1 file:text-accent-foreground"
            />
          </label>
          <p className="text-foreground/60">
            Reads the PDF&apos;s existing text layer in your browser — no upload, no
            OCR. A scanned or photographed study has no text layer and will be
            rejected.
          </p>
          {extracting && <p role="status">Extracting text…</p>}
          {extractNote && <StatusBadge level="info" label={extractNote} />}
        </div>

        <label className="flex flex-col gap-1">
          Content
          <textarea
            className="rounded-lg border border-border bg-surface p-2 font-mono text-xs"
            rows={content.length > 400 ? 12 : 3}
            maxLength={MAX_CONTENT_LENGTH}
            value={content}
            onChange={(event) => setContent(event.target.value)}
            disabled={busy}
            required
          />
        </label>
        <p className="text-foreground/60">
          {content.length.toLocaleString()} / {MAX_CONTENT_LENGTH.toLocaleString()} characters
          {content.length > ON_DEVICE_COMFORT_LENGTH &&
            " · long enough that on-device inference will likely fall back to the cloud"}
        </p>

        <button
          type="submit"
          className="rounded-lg bg-accent px-3 py-2 text-accent-foreground disabled:opacity-50"
          disabled={busy || !content.trim()}
        >
          Seal and add
        </button>
        {error && <p role="alert"><StatusBadge level="critical" label={error} /></p>}
      </form>
    </CollapsibleSection>
  );
}
