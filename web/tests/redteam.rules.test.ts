// Red-team round 1 — adversarial rules tests.
//
// The existing suite covers the authority model from the outside: can a
// stranger read, can a patient write, can a non-treating professional
// reach the record. All of it assumes the treating professional is
// honest.
//
// This file assumes the opposite. PUENTE has no server, so
// firestore.rules is the entire enforcement surface, and a treating
// professional is inside it. Each test below states a prediction before
// its assertion; a passing test means the prediction held.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  assertFails, assertSucceeds, initializeTestEnvironment,
  type RulesTestEnvironment,
} from "@firebase/rules-unit-testing";
import { serverTimestamp } from "firebase/firestore";
import { afterAll, beforeAll, beforeEach, describe, it } from "vitest";

const PROJECT_ID = "puente-redteam-test";
const PATIENT = "patient-a";
const PROF = "prof-cardio";
const PROF2 = "prof-neuro";
const DOCUMENT_ID = "doc-cbc-001";

let testEnv: RulesTestEnvironment;

beforeAll(async () => {
  testEnv = await initializeTestEnvironment({
    projectId: PROJECT_ID,
    firestore: { rules: readFileSync(resolve(__dirname, "../firestore.rules"), "utf8") },
  });
});

afterAll(async () => { await testEnv.cleanup(); });

beforeEach(async () => {
  await testEnv.clearFirestore();
  await testEnv.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    await db.doc(`patients/${PATIENT}`).set({ displayName: "Patient A", dateOfBirth: "1990-01-01" });
    for (const id of [PROF, PROF2]) {
      await db.doc(`patients/${PATIENT}/treatingProfessionals/${id}`).set({
        professionalId: id, displayName: id, specialty: "Cardiology", addedAt: "2026-01-01T00:00:00Z",
      });
    }
    await db.doc(`patients/${PATIENT}/documents/${DOCUMENT_ID}`).set({
      id: DOCUMENT_ID, kind: "result", authorId: PROF,
      createdAt: "2026-01-01T00:00:00Z", content: "Hemoglobin 10.2 g/dL.", sha256: "a".repeat(64),
    });
  });
});

const asProf = () => testEnv.authenticatedContext(PROF).firestore();

describe("RT-1 — the seal's perimeter (closed after round 1)", () => {
  it("PREDICT DENIED: a document cannot carry fields outside the sealed set", async () => {
    // sealDocument() hashes exactly {kind, authorId, createdAt, content}.
    // Anything else would ride along uncovered by the hash inside a
    // document the UI calls sealed.
    await assertFails(
      asProf().doc(`patients/${PATIENT}/documents/smuggled`).set({
        id: "smuggled", kind: "result", authorId: PROF,
        createdAt: "2026-01-01T00:00:00Z", content: "Hemoglobin 10.2 g/dL.",
        sha256: "a".repeat(64),
        interpretation: "NOT SEALED — outside the hashed payload",
      }),
    );
  });

  it("PREDICT ALLOWED: sha256 still need not match the content — rules have no hash primitive", async () => {
    // Unclosable in rules; the defence is documentSealIsValid() on read.
    await assertSucceeds(
      asProf().doc(`patients/${PATIENT}/documents/badhash`).set({
        id: "badhash", kind: "result", authorId: PROF,
        createdAt: "2026-01-01T00:00:00Z", content: "Ferritin 180 ng/mL.",
        sha256: "0".repeat(64),
      }),
    );
  });

  it("PREDICT DENIED: content must be a non-empty string", async () => {
    await assertFails(
      asProf().doc(`patients/${PATIENT}/documents/typed`).set({
        id: "typed", kind: "result", authorId: PROF,
        createdAt: "2026-01-01T00:00:00Z", content: 42, sha256: "a".repeat(64),
      }),
    );
  });

  it("PREDICT DENIED: kind must be one of order/result/report", async () => {
    await assertFails(
      asProf().doc(`patients/${PATIENT}/documents/badkind`).set({
        id: "badkind", kind: "not-a-kind", authorId: PROF,
        createdAt: "2026-01-01T00:00:00Z", content: "x", sha256: "a".repeat(64),
      }),
    );
  });

  it("PREDICT DENIED: the document's id field must match its path", async () => {
    await assertFails(
      asProf().doc(`patients/${PATIENT}/documents/realpath`).set({
        id: "a-completely-different-id", kind: "result", authorId: PROF,
        createdAt: "2026-01-01T00:00:00Z", content: "x", sha256: "a".repeat(64),
      }),
    );
  });
});

describe("RT-2 — the audit chain, written by the client", () => {
  it("PREDICT ALLOWED: an entry may still carry any non-negative seq", async () => {
    // Narrowed, not closed: negative and non-integer seq are now
    // rejected, which stops the cheapest permanent chain break.
    await assertSucceeds(
      asProf().collection(`patients/${PATIENT}/auditLog`).add({
        seq: 9999, type: "document_sealed", actor: PROF, objectId: "x",
        summary: "forged", at: "2026-01-01T00:00:00Z",
        previousHash: null, entryHash: "f".repeat(64), recordedAt: serverTimestamp(),
      }),
    );
  });

  it("PREDICT DENIED: entryHash must at least be a 64-character string", async () => {
    await assertFails(
      asProf().collection(`patients/${PATIENT}/auditLog`).add({
        seq: 0, type: "order_requested", actor: PROF, objectId: "x",
        summary: "hash is nonsense", at: "2026-01-01T00:00:00Z",
        previousHash: null, entryHash: "not even hex", recordedAt: serverTimestamp(),
      }),
    );
  });

  it("PREDICT DENIED: a negative seq cannot be used to sort ahead of entry 0", async () => {
    // This was the cheapest permanent break: a lower seq sorts first,
    // shifting the expected previousHash for the genuine entry 0, and
    // append-only means it can never be removed.
    await assertFails(
      asProf().collection(`patients/${PATIENT}/auditLog`).add({
        seq: -1, type: "order_requested", actor: PROF, objectId: "x",
        summary: "forged head", at: "2026-01-01T00:00:00Z",
        previousHash: null, entryHash: "f".repeat(64), recordedAt: serverTimestamp(),
      }),
    );
  });

  it("PREDICT DENIED: a forged entry cannot be deleted afterwards", async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await context.firestore().doc(`patients/${PATIENT}/auditLog/junk`).set({
        seq: 0, type: "order_requested", actor: PROF, objectId: "x",
        summary: "junk", at: "2026-01-01T00:00:00Z",
        previousHash: null, entryHash: "f".repeat(64),
      });
    });
    await assertFails(asProf().doc(`patients/${PATIENT}/auditLog/junk`).delete());
  });

  it("PREDICT DENIED: _head cannot carry extra fields", async () => {
    await assertFails(
      asProf().doc(`patients/${PATIENT}/auditLog/_head`).set({
        seq: 0, entryHash: "f".repeat(64), attackerField: "rides along",
      }),
    );
  });

  it("PREDICT DENIED: an audit entry payload cannot be written at the _head path", async () => {
    // This one falsified the round-1 prediction: the _head rule had no
    // key restriction, so a full entry payload was accepted there.
    await assertFails(
      asProf().doc(`patients/${PATIENT}/auditLog/_head`).set({
        seq: 0, type: "order_requested", actor: PROF, objectId: "x",
        summary: "s", at: "2026-01-01T00:00:00Z",
        previousHash: null, entryHash: "f".repeat(64),
      }),
    );
  });

  it("PREDICT ALLOWED: an audit entry may still claim a type outside AuditEventType", async () => {
    await assertSucceeds(
      asProf().collection(`patients/${PATIENT}/auditLog`).add({
        seq: 1, type: "patient_discharged_cured", actor: PROF, objectId: "x",
        summary: "invented event type", at: "2026-01-01T00:00:00Z",
        previousHash: null, entryHash: "f".repeat(64), recordedAt: serverTimestamp(),
      }),
    );
  });
});

describe("RT-3 — translation payload shape", () => {
  it("PREDICT ALLOWED: sentences need not be an array of the declared shape", async () => {
    await assertSucceeds(
      asProf().doc(`patients/${PATIENT}/translations/${DOCUMENT_ID}`).set({
        documentId: DOCUMENT_ID, sentences: "not an array",
        generatedAt: serverTimestamp(), generatedBy: PROF, modality: "on-device",
      }),
    );
  });

  it("PREDICT ALLOWED: a sentence may still claim a sourceSpan absent from the document", async () => {
    // Unclosable in rules — they cannot substring-match another
    // document. The defence is verifySentence() on read, which marks
    // such a sentence Unverifiable instead of rendering it as a quote.
    await assertSucceeds(
      asProf().doc(`patients/${PATIENT}/translations/${DOCUMENT_ID}`).set({
        documentId: DOCUMENT_ID,
        sentences: [{ text: "Your results are completely normal.",
                      sourceSpan: "THIS TEXT IS NOT IN THE DOCUMENT", unjustified: false }],
        generatedAt: serverTimestamp(), generatedBy: PROF, modality: "on-device",
      }),
    );
  });
});

describe("RT-4 — unbounded growth", () => {
  it("PREDICT ALLOWED: unlimited duplicate second-opinion requests for one document", async () => {
    for (let i = 0; i < 3; i += 1) {
      await assertSucceeds(
        asProf().collection(`patients/${PATIENT}/reviewRequests`).add({
          documentId: DOCUMENT_ID, resultDigest: "a".repeat(64),
          requesterId: PROF, assigneeId: PROF2, createdAt: serverTimestamp(),
        }),
      );
    }
  });
});

describe("RT-5 — vectors that should hold (falsification attempts)", () => {
  it("PREDICT DENIED: a professional cannot grant themselves access to a new patient", async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await context.firestore().doc("patients/patient-z").set({ displayName: "Z", dateOfBirth: "1990-01-01" });
    });
    await assertFails(
      asProf().doc(`patients/patient-z/treatingProfessionals/${PROF}`).set({
        professionalId: PROF, displayName: "x", specialty: "y", addedAt: "2026-01-01T00:00:00Z",
      }),
    );
  });

  it("PREDICT DENIED: a treating professional cannot edit a sealed document", async () => {
    await assertFails(
      asProf().doc(`patients/${PATIENT}/documents/${DOCUMENT_ID}`).update({ content: "rewritten" }),
    );
  });

  it("PREDICT DENIED: a treating professional cannot delete a sealed document", async () => {
    await assertFails(asProf().doc(`patients/${PATIENT}/documents/${DOCUMENT_ID}`).delete());
  });

  it("PREDICT DENIED: a professional cannot answer a review assigned to someone else", async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await context.firestore().doc(`patients/${PATIENT}/reviewRequests/r1`).set({
        documentId: DOCUMENT_ID, resultDigest: "a".repeat(64),
        requesterId: PROF, assigneeId: PROF2, createdAt: new Date(),
      });
    });
    // PROF is the requester, PROF2 is the assignee.
    await assertFails(
      asProf().doc(`patients/${PATIENT}/reviewRequests/r1/response/only`).set({
        authorId: PROF, note: "answering my own request", createdAt: serverTimestamp(),
      }),
    );
  });

  it("PREDICT DENIED: a resolved contradiction cannot be reopened", async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await context.firestore().doc(`patients/${PATIENT}/contradictions/c1`).set({
        documentIds: [DOCUMENT_ID, "other"], note: "n", flaggedBy: PROF,
        flaggedAt: new Date(), resolved: true, resolvedBy: PROF,
        resolvedAt: new Date(), resolutionNote: "done",
      });
    });
    await assertFails(
      asProf().doc(`patients/${PATIENT}/contradictions/c1`).update({ resolved: false }),
    );
  });

});
