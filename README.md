<p align="center">
  <img src="visual/logo-wordmark.png" alt="PUENTE" width="280">
</p>

# PUENTE

**[English](README.md) · [Español](README.es.md) · [Technical README](TECHNICAL.md)**

## The problem

A doctor writes:

> *"Hemoglobin 10.2 g/dL. MCV 72 fL. Requesting iron panel to extend the
> workup."*

The patient has no idea what that means, and in three weeks will sit in
front of a different specialist who has never seen this note — because
carrying it there was the patient's job, and papers get lost. A PDF
summarizer can paraphrase the sentence. It cannot tell the patient whether
the paraphrase is actually backed by the document, and it cannot tell the
next doctor that this order ever happened.

## What PUENTE is

PUENTE is a shared clinical record for a hospital, with a translator built
into it. Every order, result, and report stays attached to the patient and
visible to whoever is treating them — nobody has to carry it between
offices. Every sentence the translator produces is tied to the exact part
of the document that justifies it. If nothing in the document justifies a
claim, PUENTE says so instead of inventing one.

## See it work

**Input** (a real-shaped doctor's note):

```
Hemoglobin 10.2 g/dL. MCV 72 fL. Requesting iron panel to extend the workup.
```

**Output** (patient-facing translation, each sentence linked to its source span):

```
Your test shows a lower amount of hemoglobin than the reference range,
and red blood cells that are smaller than usual.                [→ source: "Hemoglobin 10.2 g/dL. MCV 72 fL."]

The doctor requested additional tests to investigate the cause.  [→ source: "Requesting iron panel to extend the workup."]
```

If a generated sentence has no matching span, PUENTE marks it
**unjustified** instead of showing it as fact — abstaining is a valid
output, not a failure.

The reverse direction works too: a patient describing symptoms in plain
language gets structured into a draft note for the professional to review.
It is never auto-promoted into a diagnosis or a confirmed finding.

## Visual walkthrough

![PUENTE screenshot 1](visual/1.png)

![PUENTE screenshot 2](visual/2.png)

![PUENTE screenshot 3](visual/3.png)

![PUENTE screenshot 4](visual/4.png)

![PUENTE screenshot 5](visual/5.png)

![PUENTE screenshot 6](visual/6.png)

![PUENTE screenshot 7](visual/7.png)

![PUENTE screenshot 8](visual/8.png)

![PUENTE screenshot 9](visual/9.png)

## Why not just summarize the PDF

| Typical PDF / chatbot summarizer | PUENTE |
|---|---|
| Explains one document in isolation | Links orders, results, reports, and reviews across specialists for the same patient |
| Can state things the source doesn't actually say | Every generated sentence cites a source span; unjustified claims are flagged, not produced |
| Patient carries the papers between doctors | The record follows the patient — no professional depends on them to relay it |
| One-way: document → explanation | Bidirectional — also structures patient-reported symptoms into a note for review |
| No record of who reviewed what | A second opinion attaches with its own authorship and timestamp, preserved alongside the original |

## How it works, briefly

- **Firebase AI Logic hybrid inference** generates the translation: Gemini
  Nano running on-device in Chrome when available, falling back to the
  Gemini Developer API in the cloud otherwise — the same feature either
  way, demonstrating both paths rather than only the cloud one.
- Every document is sealed at write time (hashed, authored, timestamped) in
  **Firestore**, so a generated sentence can always be traced back to it.
- Role-based access means a professional currently treating the patient can
  see the shared record; the patient can read their own.

Full architecture, the language decision, and the level-by-level build plan
are in the **[Technical README](TECHNICAL.md)**.

## What it can read today

Narrowly, and worth knowing before you try it:

- **Text, or a PDF that already has a text layer** — up to 20 000
  characters, tagged as an order, a result or a report. Extraction runs
  in your browser; the file is never uploaded. It is **not OCR**: a
  scanned or photographed study is rejected, and says so. Extraction
  fills the field for the professional to check — it never seals
  anything unreviewed.
- **The translator runs on any document in the record**, re-reading and
  re-sealing the original first and refusing if the hash does not match.
- **No reference ranges, no diagnosis, no risk score.** PUENTE never says
  a value is abnormal on its own authority, and never recommends
  anything.
- **No DICOM, HL7, FHIR or CSV**, and no structured extraction of
  analytes into fields.

The full capability and gap list is in
[`TECHNICAL.md`](TECHNICAL.md#what-puente-can-read-today).

> **Do not put real patient data into the live demo** — and note that
> `npm run dev` on your own machine still writes to that same shared
> cloud project. The demo account passwords are published in this
> repository and shown on the sign-in page, documents are append-only
> with no delete, and the cloud inference path sends text to the Gemini
> Developer API. `npm run dev:local` against the emulator keeps stored
> data on your machine. See
> [Before putting real clinical data in this](TECHNICAL.md#before-putting-real-clinical-data-in-this).

## On the interface being plain

The design and the frontend of this software are plain on purpose.

I am disabled. I have ADHD and I am autistic, and a lot of stimulus
confuses me. Buttons, colours, all of it is surface area for cognitive
load. The system is built to spare the person that extra work — which
is also why it can be used by someone of any age, and why that is an
advantage for older adults as well.

It seemed especially important here, because when we are facing a
medical situation we are often under fear, stress and uncertainty. I
did not want cheerful or loud colours.

In practice that means: one accent colour; semantic colour reserved for
status and never used as decoration; severity always carried by the
text, so a badge is never only a colour; and collapsed sections
wherever the detail is optional. The most visually prominent thing on a
record is the clinical text itself.

Where the interface is loud, it is deliberate — an unverifiable
citation, a broken seal, an overdue order. Keeping everything else
quiet is what makes those legible.

I chose Apache 2.0, as I do in almost all of my repositories, so that
anyone can use it and modify it however they prefer.

## Run it yourself

There is no backend service to deploy — PUENTE is a Next.js frontend and
Firebase (Firestore, Auth, AI Logic). "Running the backend" means either
pointing it at the local Firebase emulators, or at a Firebase project of
your own.

**Prerequisites:** Node.js 20+, and Java (the Firestore emulator needs
it). For on-device inference, a Chrome with Built-in AI available;
without it the app falls back to cloud inference and says so on each
draft.

### Option A — fully local (recommended, and the only safe way to use your own documents)

Nothing written here leaves your machine. Storage and sign-in both run
on localhost.

```bash
git clone https://github.com/annatchijova/puente.git
cd puente/web
npm install

cp .env.local.example .env.local
# Add NEXT_PUBLIC_FIREBASE_USE_EMULATOR=true to .env.local.
# The other NEXT_PUBLIC_FIREBASE_* values are only needed if you also
# want cloud inference; leave them blank for an on-device-only run.
```

Then, in three terminals (or background the first two):

```bash
npm run emulators      # Firestore :8089, Auth :9099, emulator UI :4000
npm run seed:emulator  # fictional patients, documents and demo accounts
npm run dev:local      # http://localhost:3000
```

Sign in with any account listed on the sign-in page — password
`puente-demo-2026`. The emulators hold no data between restarts, so
re-run `seed:emulator` after each `emulators` start.

### Option B — against your own Firebase project

Needed only if you want to deploy it, or exercise the cloud inference
path with your own quota. Create a Firebase project (the free Spark plan
is enough), enable Firestore, Email/Password auth, and AI Logic, then:

```bash
cp .env.local.example .env.local   # fill in your own NEXT_PUBLIC_FIREBASE_* values
npx firebase deploy --only firestore:rules

# Seeds the real project. Requires application-default credentials with
# write access, e.g. `gcloud auth application-default login`.
npx tsx scripts/seed.ts
npx tsx scripts/seed-auth-users.ts

npm run dev            # http://localhost:3000
```

Cloud inference also requires App Check on `firebaseml.googleapis.com`.
Register a debug token under Firebase Console → App Check → your web app
→ Manage debug tokens, and put it in
`NEXT_PUBLIC_FIREBASE_APPCHECK_DEBUG_TOKEN`. Without it, cloud-path
requests fail `401 UNAUTHENTICATED` while on-device keeps working — a
failure that is invisible on a machine where on-device is available.

### Using it

Signed in as a professional, on a patient record:

1. **Add a document** — paste text, or pick a PDF to pull its text layer
   into the field. Read what came out before sealing it; extraction
   flattens tables. "Seal and add" hashes and stores it, permanently.
2. **Draft a plain-language explanation** on any document. Each sentence
   arrives with the span of the source that backs it, or marked
   unjustified. The badge says whether it ran on-device or in the cloud.
3. **Save it to the record** once you have read it. From then on the
   patient sees it, and every citation is re-checked against the
   document each time it is displayed.
4. Request a **second opinion**, advance an **order** through its
   states, flag a **contradiction** between two documents, and read the
   **audit trail** at the bottom.

Signed in as a patient, the same record is read-only: documents, their
explanations, and the order states — no authoring, no second opinions.

### Tests

```bash
npm run test:rules   # 44 Firestore rules tests against the emulator
```

Twenty of those are adversarial, written from the point of view of a
treating professional calling Firestore directly rather than an
outsider. They are the regression net for the security review described
in [`TECHNICAL.md`](TECHNICAL.md#verification-on-read).

### Live demo

[puente-pi-mauve.vercel.app](https://puente-pi-mauve.vercel.app) — the
sign-in page lists the fictional demo accounts. Fictional data only; see
the warning above about putting anything real into it.

## Status

Levels 1 through 6 are built and verified end-to-end — shared record with
provenance, traceable translation, order tracking, peer review, patient
view and accessibility, and clinical observability (documentary
contradiction flagging, an explainability/provenance panel, and a
tamper-evident audit trail). See [`docs/levels.md`](docs/levels.md) for
what each level adds. Data used anywhere in this repo is fictional.

## Scope for this build

A single hospital, with fictional patients and professionals for the demo
— not an inter-institutional network. See
[`docs/levels.md`](docs/levels.md) for what each build level adds.

## A note on where this stands

This has only ever been exercised against fictional patients, professionals,
and documents — never real clinical data, and never a real hospital's
workflow. Levels 1 through 6 work and are tested, but "works in this demo"
and "ready for an actual clinic" are different claims; see
[`TECHNICAL.md`](TECHNICAL.md#known-gaps--what-has-not-been-built)
for what hasn't been done yet (a dedicated security/secrets review, broader
adversarial testing of the translation's source-span attribution, real
multi-institution use). There is real work ahead before this could handle
real patients.

## Repository

```
puente/
├── web/           # Next.js app: shared record UI, translation UI, Firebase AI Logic
├── docs/          # language decision and level-by-level build plan
├── TECHNICAL.md   # architecture, data model, authority boundaries, limitations
└── LICENSE        # Apache 2.0
```

## License

Apache License 2.0 — see [`LICENSE`](LICENSE).
