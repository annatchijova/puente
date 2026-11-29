"use client";

import { useState, type FormEvent } from "react";
import Card from "@/components/ui/Card";
import StatusBadge from "@/components/ui/StatusBadge";
import CollapsibleSection from "@/components/ui/CollapsibleSection";
import { flagContradiction, resolveContradiction, useContradictions } from "@/lib/contradictions";
import type { ClinicalDocument } from "@/lib/types";

/** Professional-only. Manual flagging only — no automated detection. */
export default function ContradictionFlag({ patientId, uid, documents }: {
  patientId: string;
  uid: string;
  documents: ClinicalDocument[];
}) {
  const { contradictions, error } = useContradictions(patientId);
  const [docA, setDocA] = useState("");
  const [docB, setDocB] = useState("");
  const [note, setNote] = useState("");
  const [pending, setPending] = useState(false);
  const [flagError, setFlagError] = useState("");
  const [resolveError, setResolveError] = useState("");

  const unresolved = (contradictions ?? []).filter((c) => !c.resolved);
  const resolved = (contradictions ?? []).filter((c) => c.resolved);

  function flag(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!docA || !docB || docA === docB || !note.trim()) return;
    setPending(true);
    setFlagError("");
    flagContradiction(patientId, uid, docA, docB, note.trim())
      .then(() => {
        setDocA("");
        setDocB("");
        setNote("");
      })
      .catch((err) => setFlagError(err instanceof Error ? err.message : "Could not flag this contradiction."))
      .finally(() => setPending(false));
  }

  function resolve(contradictionId: string, resolutionNote: string) {
    setResolveError("");
    return resolveContradiction(patientId, contradictionId, uid, resolutionNote).catch((err) => {
      // Every other write path in this app surfaces its failure; a resolve
      // that silently does nothing is the one case a professional could
      // mistake for success (CLAUDE.md 5.3 - honest degradation).
      setResolveError(err instanceof Error ? err.message : "Could not resolve this contradiction.");
      throw err;
    });
  }

  return (
    <section className="space-y-3">
      <h2 className="font-medium text-foreground">Documentary contradictions</h2>
      {error && <p role="alert"><StatusBadge level="critical" label="Could not load contradictions." /></p>}

      {documents.length >= 2 && (
        <form onSubmit={flag} className="flex flex-wrap items-end gap-2 text-sm">
          <label className="flex flex-col gap-1">
            Document A
            <select className="rounded-lg border border-border bg-surface p-2" value={docA}
              onChange={(e) => setDocA(e.target.value)} disabled={pending}>
              <option value="">Select a document</option>
              {documents.map((d) => <option key={d.id} value={d.id}>{d.id} — {d.kind}</option>)}
            </select>
          </label>
          <label className="flex flex-col gap-1">
            Document B
            <select className="rounded-lg border border-border bg-surface p-2" value={docB}
              onChange={(e) => setDocB(e.target.value)} disabled={pending}>
              <option value="">Select a document</option>
              {documents.map((d) => <option key={d.id} value={d.id}>{d.id} — {d.kind}</option>)}
            </select>
          </label>
          <label className="flex flex-col gap-1">
            Note
            <input className="rounded-lg border border-border bg-surface p-2" value={note} required maxLength={300}
              onChange={(e) => setNote(e.target.value)} disabled={pending} />
          </label>
          <button type="submit" className="rounded-lg bg-accent px-3 py-2 text-accent-foreground disabled:opacity-50"
            disabled={pending || !docA || !docB || docA === docB || !note.trim()}>
            Flag
          </button>
        </form>
      )}
      {flagError && <p role="alert"><StatusBadge level="critical" label={flagError} /></p>}
      {resolveError && <p role="alert"><StatusBadge level="critical" label={resolveError} /></p>}

      <ul className="space-y-2">
        {unresolved.map((c) => (
          <Card as="li" key={c.id} className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge level="warning" label="Unresolved" />
              <span className="text-sm">{c.documentIds[0]} ↔ {c.documentIds[1]}</span>
            </div>
            <p className="text-sm">{c.note}</p>
            <ResolveForm onResolve={(note) => resolve(c.id, note)} />
          </Card>
        ))}
        {resolved.map((c) => (
          <CollapsibleSection key={c.id} summary={`Resolved: ${c.documentIds[0]} ↔ ${c.documentIds[1]}`}>
            <p>{c.note}</p>
            {c.resolutionNote && <p className="mt-1 text-foreground/70">Resolution: {c.resolutionNote}</p>}
          </CollapsibleSection>
        ))}
      </ul>
    </section>
  );
}

/**
 * Inline, in-page resolution note. Replaces a window.prompt(): a native
 * modal blocks the whole tab, cannot be styled or made accessible, and
 * gave no way to report a failed write back to the professional.
 */
function ResolveForm({ onResolve }: { onResolve: (note: string) => Promise<void> }) {
  const [note, setNote] = useState("");
  const [pending, setPending] = useState(false);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!note.trim()) return;
    setPending(true);
    onResolve(note.trim())
      .then(() => setNote(""))
      .catch(() => {})
      .finally(() => setPending(false));
  }

  return (
    <form onSubmit={submit} className="flex flex-wrap items-end gap-2 text-sm">
      <label className="flex flex-col gap-1">
        Resolution note
        <input
          className="rounded-lg border border-border bg-surface p-2"
          value={note}
          required
          maxLength={300}
          onChange={(event) => setNote(event.target.value)}
          disabled={pending}
        />
      </label>
      <button
        type="submit"
        className="rounded-lg bg-accent px-3 py-2 text-accent-foreground disabled:opacity-50"
        disabled={pending || !note.trim()}
      >
        Mark resolved
      </button>
    </form>
  );
}
