"use client";

import Link from "next/link";
import Image from "next/image";
import { useAuth } from "@/lib/AuthProvider";
import Card from "@/components/ui/Card";
import StatusBadge from "@/components/ui/StatusBadge";
import TopBar from "@/components/ui/TopBar";

/**
 * The three properties that distinguish PUENTE from a PDF summarizer, in
 * the order the README argues them. Stated as what the system does, not
 * as marketing adjectives — each one is checkable in the demo below.
 */
const GUARANTEES = [
  {
    title: "Every sentence cites its source",
    body: "A generated explanation carries the exact span of the document that justifies it — traceable back to a sealed original, not paraphrased into the void.",
  },
  {
    title: "Documents are sealed on write",
    body: "Each order, result and report is hashed (SHA-256), authored and timestamped the moment it is saved, and never edited afterward.",
  },
  {
    title: "Abstention is a valid output",
    body: "When nothing in the source supports a claim, PUENTE marks it unjustified instead of presenting it as fact.",
  },
];

const DEMO_CASES = [
  {
    href: "/patient/patient-demo-001",
    label: "Demo case 1",
    title: "Documentary contradiction",
    body: "Two results in tension — hemoglobin low, follow-up iron panel normal. On-device translation, an open second opinion, and a contradiction for a professional to flag.",
  },
  {
    href: "/patient/patient-demo-002",
    label: "Demo case 2",
    title: "Order tracking and second opinion",
    body: "A chest X-ray order and its report. Cloud-generated translation, an order left overdue past its demo window, and a second opinion already answered.",
  },
];

export default function Home() {
  const { user, loading, signOutUser } = useAuth();

  return (
    <>
      <TopBar>
        <StatusBadge level="info" label="Demo build · fictional data only" />
      </TopBar>

      <main className="mx-auto w-full max-w-5xl flex-1 px-6 py-14 sm:py-20">
        <section className="max-w-2xl">
          <Image
            src="/logo.png"
            alt="PUENTE logo"
            width={112}
            height={112}
            priority
            className="mb-8 h-28 w-28 rounded-3xl"
          />
          <h1 className="text-4xl font-semibold tracking-tight text-foreground sm:text-5xl">
            A shared clinical record that{" "}
            <span className="text-accent">shows its sources</span>
          </h1>
          <p className="mt-5 text-lg leading-relaxed text-foreground/70">
            Every order, result and report stays attached to the patient and
            visible to whoever is treating them — nobody has to carry it
            between offices. Every sentence the translator produces is tied to
            the exact part of the document that justifies it.
          </p>
        </section>

        <section aria-label="What PUENTE guarantees" className="mt-12 grid gap-4 sm:grid-cols-3">
          {GUARANTEES.map((guarantee) => (
            <Card as="section" key={guarantee.title} className="space-y-2">
              <h2 className="font-medium text-foreground">{guarantee.title}</h2>
              <p className="text-sm leading-relaxed text-foreground/70">{guarantee.body}</p>
            </Card>
          ))}
        </section>

        <section aria-label="Demo cases" className="mt-12">
          {loading ? (
            <p role="status" className="text-foreground/70">Loading…</p>
          ) : user ? (
            <>
              <div className="flex flex-wrap items-center gap-3">
                <h2 className="text-lg font-medium text-foreground">Open a demo record</h2>
                <StatusBadge level="stable" label={`Signed in as ${user.email}`} />
              </div>
              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                {DEMO_CASES.map((demoCase) => (
                  <Card as="section" key={demoCase.href} className="space-y-2">
                    <p className="text-xs font-medium uppercase tracking-wide text-foreground/50">
                      {demoCase.label}
                    </p>
                    <h3 className="font-medium text-foreground">{demoCase.title}</h3>
                    <p className="text-sm leading-relaxed text-foreground/70">{demoCase.body}</p>
                    <Link
                      className="inline-block rounded-lg bg-accent px-4 py-2 text-sm font-medium text-accent-foreground"
                      href={demoCase.href}
                    >
                      Open record
                    </Link>
                  </Card>
                ))}
              </div>
              <button
                onClick={() => signOutUser()}
                className="mt-6 text-sm text-foreground/60 underline"
              >
                Sign out
              </button>
            </>
          ) : (
            <Card as="section" className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 className="font-medium text-foreground">Sign in to open a demo record</h2>
                <p className="mt-1 text-sm text-foreground/70">
                  Fictional demo accounts, listed on the sign-in page — no real
                  patient data anywhere in this build.
                </p>
              </div>
              <a
                className="rounded-lg bg-accent px-4 py-2 text-sm font-medium text-accent-foreground"
                href="/login"
              >
                Sign in
              </a>
            </Card>
          )}
        </section>
      </main>
    </>
  );
}
