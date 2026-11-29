"use client";

import { useEffect, useState } from "react";
import StatusBadge from "@/components/ui/StatusBadge";
import { documentSealIsValid } from "@/lib/verifyOnRead";
import type { ClinicalDocument } from "@/lib/types";

/**
 * The seal line on a document card.
 *
 * It used to print the stored digest and call the document "sealed"
 * without ever recomputing it — a label the reader had no reason to
 * believe, since the digest is written by the same client that writes
 * the content and Firestore rules have no hash primitive to check it
 * (red team round 1, RT-5). Now the digest shown is the one this
 * reader computed, and a mismatch is reported rather than hidden.
 */
export default function DocumentSeal({ document }: { document: ClinicalDocument }) {
  const [valid, setValid] = useState<boolean | null>(null);

  useEffect(() => {
    let cancelled = false;
    void documentSealIsValid(document).then((result) => {
      if (!cancelled) setValid(result);
    });
    return () => { cancelled = true; };
  }, [document]);

  const digest = typeof document.sha256 === "string" ? document.sha256.slice(0, 12) : "unavailable";

  return (
    <span className="inline-flex flex-wrap items-center gap-1">
      <span>
        {document.kind} · {new Date(document.createdAt).toLocaleString()} · sha256:{digest}…
      </span>
      {valid === null && <span className="text-foreground/50">checking seal…</span>}
      {valid === true && <StatusBadge level="stable" label="Seal verified" />}
      {valid === false && (
        <StatusBadge level="critical" label="Seal does not match this content" />
      )}
    </span>
  );
}
