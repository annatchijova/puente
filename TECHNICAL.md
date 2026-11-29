# PUENTE — Technical README

This is the unsoftened account: architecture, data model, authority
boundaries, design decisions, and current limitations. The primary
[README](README.md) / [README.es.md](README.es.md) are the entry point for
"what is this and why"; this document is for auditing or extending it.

## Architecture layers

Four layers, kept separate so that a change in one (e.g. swapping the LLM
backend) cannot silently change another:

| Layer | Responsibility |
|---|---|
| Documental | Store documents, versions, authorship, provenance |
| Collaborative | Permissions, consultations, comments, peer review |
| Hybrid AI | Explanations, summaries, structuring of patient input |
| Control | Verifiable rules, tracking states, audit, abstention |

The Hybrid AI layer never writes directly to a sealed document — it
produces a translation *of* an already-sealed source, and the translation
is stored beside the source, not inside it. Swapping the inference backend
(on-device Gemini Nano ↔ cloud Gemini Developer API) must change only wording, never
which source document a claim is traced to. This mirrors the same
LLM-out-of-the-decision-path discipline used in this author's other
sealed-result projects (VIGÍA, VELO): the model explains a fixed artifact,
it does not produce the artifact.

## Data model (current)

- `patients/{id}` — fictional patient record.
- `patients/{id}/documents/{docId}` — an order, result, or report. Carries
  `authorId`, `createdAt`, and a SHA-256 hash of its canonical content,
  sealed at write time. Entered by a treating professional via
  `DocumentUpload.tsx` / `lib/documents.ts` — a patient can never author
  one (enforced by `firestore.rules`, not just the UI).
- `patients/{id}/translations/{docId}` — generated explanation(s) for a
  document, each sentence carrying a reference to the source span it was
  derived from, or an explicit `unjustified: true` flag when no span
  supports it.
- `patients/{id}/orders/{orderId}` — state machine: `requested` →
  `scheduled` → `performed` → `result_received` → `result_reviewed`.
- `patients/{id}/reviewRequests/{requestId}` (+ nested `response/only`) —
  Level 4 peer review: a second opinion requested from a named colleague
  on a specific document, with its own `authorId`/`createdAt`. Never
  overwrites the original interpretation; patient reads are denied
  outright.
- `patients/{id}/contradictions/{contradictionId}` — Level 6.1: a
  professional manually flags two documents as contradictory; resolved
  exactly once, never reopened or edited further. No automated detection.
- `patients/{id}/auditLog/_head` + `patients/{id}/auditLog/{entryId}` —
  Level 6.3: append-only, hash-chained audit trail (`seq` strictly
  increasing from 0, each entry's hash covering the previous entry's
  hash). Verified independently by `lib/audit.ts`'s `verifyChain`, not by
  the Firestore rules themselves.

## Authority model

- A professional sees a patient's shared record only while they are listed
  as currently treating that patient. This is checked at read time, not
  granted permanently at first contact.
- A patient can read their own record and translations. A patient cannot
  create, edit, or request studies.
- A peer-review request requires both professionals to already have
  standing access to the patient; PUENTE does not grant access *because*
  a review was requested.
- None of this is implemented as a "security pass" added after the fact —
  it is part of Level 1 by construction; see `docs/levels.md`.

## Language decision

Full derivation (forces, rejected candidates, reopen condition) in
[`docs/language-decision.md`](docs/language-decision.md). Summary:
TypeScript end-to-end, because hybrid on-device/cloud inference is only
exposed via the Firebase AI Logic Web SDK (Chrome Built-in AI), which
fixes the frontend as JS/TS — and no identified force justified a second
language on the backend inside the delivery window.

## Build levels

Full roadmap in [`docs/levels.md`](docs/levels.md). Each level is a usable
state of the product, not a technical phase — there is no "security level"
separate from the rest, since authority and provenance are present from
Level 1.

## What PUENTE can read today

Stated narrowly on purpose. Everything below was verified against the
current code, not against the roadmap.

**Input format.** Text, up to 20 000 characters, tagged as `order`,
`result` or `report`. It can be typed, pasted, or extracted from a PDF.

**PDF.** `lib/pdfText.ts` reads a PDF's **existing text layer** in the
browser with pdf.js — the file is never uploaded anywhere, and the
worker is bundled locally so extraction needs no network. It is **not
OCR**: a scanned or photographed study is a bitmap with no text layer and
is rejected with that reason stated, rather than silently yielding an
empty field. The file is sniffed by magic bytes (`%PDF-`), not by its
extension or reported MIME type, and capped at 10 MB.

Extraction **fills the textarea; it never bypasses it.** PDF text layers
routinely lose table structure and reading order, and a lab report is
mostly tables — in testing, a two-column `Hemoglobin 11.4 g/dL
(ref 12.0-15.5)` row flattens into a single run of text. The
professional reads and corrects the extraction, and what gets sealed is
what they approved. Still no DICOM, HL7/FHIR or CSV.

**What happens to that text.** It is sealed (SHA-256 over canonical JSON
of kind + author + timestamp + content), stored, and shown to every
treating professional and to the patient. That path works for any text
you give it.

**What the translator can run on.** Any document in the record that does
not already have a saved translation. Before generating, `TraceableDraft`
re-reads the document from the server and re-seals it, refusing unless
the recomputed hash matches the stored one and the caller is a treating
professional — so a draft is always derived from an intact sealed
original, never from whatever the client is holding. That hash check is
the security property and it is document-agnostic; an earlier version
additionally compared the content against one hardcoded demo string,
which was scaffolding, not a guarantee.

Translations remain create-only: once saved, a document's explanation is
fixed, and the generate affordance disappears for it.

**What the translation actually guarantees.** Each generated sentence
must quote a span that occurs **verbatim and exactly once** in the source
(`lib/traceableDraft.ts` checks `indexOf === lastIndexOf`). A sentence
whose quote is absent, altered, or ambiguous because it appears twice is
marked **unjustified** rather than shown as fact. At most 8 sentences per
draft. This is documentary traceability — the span proves where a claim
came from, never that the claim is clinically correct.

**Language.** The prompts ask for plain English output and the demo
content is English. Nothing has been tested against Spanish-language
clinical documents.

**Reference ranges.** There are none. PUENTE holds no table of normal
values and performs no comparison against one. When a generated sentence
says a value is below the reference range, that wording came from the
language model's own knowledge, not from a lookup PUENTE can verify —
which is exactly why the span requirement exists and why the sentence is
only ever presented next to its source.

## Before putting real clinical data in this

Do not add real patient data — your own included — to the deployed demo
at `puente-pi-mauve.vercel.app`. Three concrete reasons, none of them
hypothetical:

1. **The demo credentials are public.** All five accounts and the shared
   password are printed in this file and rendered on the sign-in page
   itself. The three professional accounts treat both demo patients, so
   anything added to `patient-demo-001` or `patient-demo-002` is readable
   by anyone who reads this repository. Entering a real study there
   publishes it.
2. **Documents are append-only.** `firestore.rules` denies `update` and
   `delete` on documents by design. There is no delete, no redaction and
   no amendment path in the application. A mistake is permanent.
3. **The cloud inference path leaves the device.** When Chrome's built-in
   Gemini Nano is unavailable, Firebase AI Logic sends the document text
   to the Gemini Developer API. The on-device path keeps it local; which
   path runs is the SDK's decision, not PUENTE's.

**`next dev` alone does not make this local.** Without the flag below,
a development server still reads and writes the shared cloud project in
`.env.local`, so everything above applies to localhost too.

To keep stored data on your machine:

```bash
cd web
npm run emulators      # Firestore + Auth on 8089 / 9099, UI on 4000
npm run seed:emulator  # fictional patients, documents and demo accounts
npm run dev:local      # NEXT_PUBLIC_FIREBASE_USE_EMULATOR=true
```

`lib/firebase.ts` then points Firestore and Auth at the emulators under
the project id `puente-local`. **No Firebase project is needed for this
path**: the `NEXT_PUBLIC_FIREBASE_*` values may be left blank and local
placeholders are substituted, because the emulators authenticate nothing
— the Auth SDK merely refuses to construct without a non-empty `apiKey`.

App Check still initializes in local mode when a debug token is present.
It gates the AI Logic endpoint, which has no emulator and is reached
over the network regardless; skipping it locally made cloud inference
fail `401` while on-device kept working, which is the same invisible
breakage that hid the original App Check bug.

Point 3 above still stands: **Firebase AI Logic has no emulator.** If
the SDK routes a generation to the cloud, the document text reaches the
Gemini Developer API even in local mode. Each generated draft reports
which path actually ran, so check the badge.

## Verification on read

PUENTE has no server, so every guarantee is produced by a client and
consumed by a client. A red-team pass found the consequence: the
verbatim-span rule ran only in the client that *generated* a
translation, and the seal only in the client that *wrote* a document,
while the reader re-checked neither. A treating professional calling
Firestore directly could store a translation citing a span that appears
nowhere in the source, and the patient was shown it in the ordinary
citation style with no warning.

Firestore rules cannot close this — they have no hash primitive and no
way to substring-match one document against another. So the checks live
in `lib/verifyOnRead.ts` and run wherever a claim is displayed:

- **Every citation is re-checked against the document.** A span absent
  from the source, or ambiguous because it occurs twice, renders as
  **Unverifiable** with the sentence struck through, in both the patient
  view and the professional's provenance panel. Such a sentence is also
  excluded from text-to-speech, the one surface where a listener cannot
  see the warning beside the claim.
- **Every document's seal is recomputed before it is called sealed.**
  The digest shown is the one the reader computed; a mismatch says so.

The rules were tightened alongside (`hasOnly` plus type assertions on
documents and `auditLog/_head`, a non-negative-integer `seq`), but those
narrow the vector rather than closing it. Verification on read is the
actual defence, and `web/tests/redteam.rules.test.ts` keeps the
adversarial cases from regressing.

**What this still does not give you.** A verified span proves the quote
is really in the document. It does not prove the sentence attached to it
follows from the quote — a true quotation can sit beside a false claim,
and no check here detects that.

## Known gaps — what has not been built

Grouped by what a reader is most likely to assume is already there.

**Ingestion**
- No OCR. A scanned or photographed study cannot be read at all; only
  PDFs carrying a text layer work.
- PDF extraction is lossy on tables — the dominant layout in lab
  reports. Output is a draft for a human to correct, and nothing
  measures how often it needs correcting.
- No structured extraction: an analyte, its value, its unit and its
  reference range are not parsed out of the text into fields. The
  document is an opaque string with a hash.
- No DICOM, HL7, FHIR or CSV.
- Documents cap at 20 000 characters; longer studies must be split, and
  nothing links the parts.

**Translation**
- No Spanish output path.
- Long documents exceed the on-device model's context and silently fall
  back to cloud inference. The form warns past 4000 characters and each
  draft reports which path ran, but PUENTE does not prevent the
  fallback.
- No reference-range comparison, no unit normalization, no flagging of
  values as abnormal by PUENTE itself.
- Span attribution has not been adversarially tested — against documents
  with repeated phrases, adversarial text, or a model that paraphrases
  its quote instead of copying it. The failure mode is known (the
  sentence is marked unjustified), the failure *rate* is not measured.
- No evaluation set, no accuracy number, no clinician review of outputs.
  There is no basis in this repository for any claim about translation
  quality.

**Clinical reasoning**
- No automated contradiction detection: a professional flags two
  documents by hand. This is deliberate (Level 6 bans predictive models
  in the decision path), not an omission, but it means nothing watches
  the record for you.
- No longitudinal reasoning: nothing compares a result to the same
  patient's earlier results, or notices a trend.
- No triage, risk score, diagnosis, or recommendation of any kind, and
  none is planned.

**Record management**
- No correction or amendment mechanism. Real clinical records need one
  (an erratum that preserves the original); PUENTE has append-only
  storage and nothing else.
- Treating-professional membership is seed/admin-only: `firestore.rules`
  denies all client writes to it. There is no way in the application to
  add a professional to a patient, and — more importantly — **no way to
  revoke one**. The authority model checks membership at read time, which
  is the right design, but nothing can change the membership.
- No patient-initiated actions at all, by design.
- No export, retention policy, or deletion path. Nothing here is shaped
  by GDPR, HIPAA, or Argentina's Ley 25.326.

**Operations and security**
- App Check is enforced on `firebaseml.googleapis.com` but satisfied by a
  **debug token** (`NEXT_PUBLIC_FIREBASE_APPCHECK_DEBUG_TOKEN` in
  `lib/firebase.ts`, registered under Firebase Console → App Check → this
  app → debug tokens), not a real attestation provider. It was found
  broken on 2026-11-28 — every cloud-path request failed with
  `401 UNAUTHENTICATED: Firebase App Check token is invalid`, invisible
  during normal development because on-device inference never calls that
  endpoint at all — and fixed. A non-demo deployment needs a reCAPTCHA
  v3/Enterprise provider instead.
- The on-device/cloud routing decision is the Firebase AI Logic SDK's;
  PUENTE does not second-guess or override it.
- No rate limiting, quota, or abuse protection on any write path or on
  inference.
- No dedicated secrets review has been done.
- No server-side code at all: every write goes straight from the browser
  to Firestore, so `firestore.rules` is the *entire* enforcement surface.
  It has 24 tests; it has not had an independent security review.
- The audit log's `seq` and hashes are computed client-side. Rules check
  who may append and that `seq` advances, but cannot verify a hash (no
  hash primitive in the rules language). Tamper-*evidence* comes from
  `verifyChain` recomputing the chain on read. Two limits, both confirmed
  experimentally: a chain **fabricated from scratch verifies clean**, so
  the badge says "Chain internally consistent" and not "verified"; and a
  single appended entry with an out-of-order `seq` breaks verification
  for the whole chain, with no way to delete it afterwards. Rules now
  reject negative and non-integer `seq`, which stops the cheapest version
  of that, not all of it.

**Scale and scope**
- Single hospital, single Firestore project, no inter-institutional
  identity or interoperability.
- Every list in the UI is unpaginated and every listener is unbounded; no
  patient with a realistic document count has ever been loaded.
- Never run against a real clinical workflow, a real institution, or a
  real patient.
- No real patient data exists or is used anywhere in this repository.
  Every identifier, value and document is fictional.

## Demo accounts

Fictional, Spark-plan email/password accounts, all with password
`puente-demo-2026`:

| Email | Role |
|---|---|
| `cardiologist@puente.demo` | Treating professional (Cardiology) |
| `neurologist@puente.demo` | Treating professional (Neurology) |
| `clinician@puente.demo` | Treating professional (Internal Medicine) |
| `patient@puente.demo` | The patient for demo case 1 (`patient-demo-001`) |
| `patient2@puente.demo` | The patient for demo case 2 (`patient-demo-002`) |

The three professional accounts treat both demo patients. After signing in,
the home page links to both:

- **`patient-demo-001`** — two results in documentary tension (hemoglobin
  low, but the follow-up iron panel is normal), an on-device-generated
  translation, and an open second-opinion request. The seed deliberately
  plants the tension but does **not** pre-flag it: Level 6.1 contradiction
  flagging is exercised live from the "Documentary contradictions" panel,
  which is the point — a professional judges the tension, nothing
  detects it automatically.
- **`patient-demo-002`** — an order (chest X-ray) and its report: exercises
  a different document kind pairing, a translation seeded with `cloud`
  modality (the other half of the on-device/cloud hybrid pair), an order
  left in `requested` past its demo deadline (the overdue-order warning
  badge), and an already-answered second opinion.

## Deployment

The live demo is deployed on **Vercel** (`vercel --prod` from the repo
root — the Vercel project's Root Directory is set to `web`, so running it
from inside `web/` fails with `Root Directory "web" does not exist` — or
automatically on push to `main` via the connected GitHub integration),
reading `NEXT_PUBLIC_FIREBASE_*` as public Config-type environment
variables — these are Firebase's public web-app identifiers, not secrets;
access control is enforced by Firestore rules and Auth, not by hiding
them. Firebase itself (Firestore, Auth, AI Logic) stays on the Spark
(free) plan; only the Next.js frontend is hosted on Vercel; Firebase App
Hosting was considered first but requires the paid Blaze plan.
`web/.npmrc` sets `legacy-peer-deps=true` — required for `npm install` to
resolve `@firebase/rules-unit-testing` and `vitest`'s peer dependencies
against `firebase@13`; without it, both local installs and Vercel's build
fail.

## Running tests

Firestore rules tests (authority boundaries, translation traceability, the
Level 6.3 audit trail) run against the local Firestore emulator — they
never touch the real `puente-project-sprint-36b4a` project:

```
cd web
npm run test:rules
```

Requires Java (for the emulator) and `firebase-tools` (installed as a dev
dependency). `firebase.json` pins the emulator to port 8089 — 8080 is
commonly held by other local services on this machine (open-webui).

## Repository tree

```
puente/
├── web/
│   ├── src/app/           # Next.js App Router pages
│   ├── src/lib/firebase.ts  # Firebase client init (env-driven, no secrets committed)
│   ├── tests/             # Firestore rules test suite (npm run test:rules)
│   └── .env.local.example   # required Firebase project variables
├── docs/
│   ├── language-decision.md  # full language decision record
│   └── levels.md              # full level-by-level build plan
├── README.md / README.es.md  # primary, human-facing
├── TECHNICAL.md               # this file
└── LICENSE                    # Apache 2.0
```
