import Card from "@/components/ui/Card";
import StatusBadge from "@/components/ui/StatusBadge";
import SpeechButton from "@/components/ui/SpeechButton";
import { verifySentence } from "@/lib/verifyOnRead";
import type { TrackedTranslation } from "@/lib/translations";

/**
 * Read-only renderer for a persisted translation — used for both roles.
 *
 * Every citation is re-checked against the source document here, not
 * trusted from the stored record. Red team round 1 (RT-1) wrote a
 * translation quoting a span that appears nowhere in the document and
 * this component rendered it as an ordinary citation to the patient,
 * because the verbatim-span rule only ever ran in the client that
 * generated the draft. Firestore rules cannot perform a substring check
 * against another document, so the reader has to do it.
 */
export default function TranslationView({
  translation,
  source,
}: {
  translation: TrackedTranslation;
  /** The sealed document's content — the only thing a span may be checked against. */
  source: string;
}) {
  const verdicts = translation.sentences.map((sentence) => verifySentence(sentence, source));
  const ungroundedCount = verdicts.filter((verdict) => verdict === "ungrounded").length;

  // Only spoken sentences that actually hold up: text-to-speech is the
  // one surface where a patient cannot see the warning badge next to
  // the claim, so an unverifiable sentence must not be read aloud.
  const fullText = translation.sentences
    .filter((_, index) => verdicts[index] === "grounded")
    .map((sentence) => sentence.text)
    .join(" ");
  const generatedAt = translation.generatedAt?.toDate();

  return (
    <Card className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <h4 className="font-medium">Plain-language explanation</h4>
        <StatusBadge
          level="info"
          label={`${translation.modality} · ${generatedAt && Number.isFinite(generatedAt.getTime()) ? generatedAt.toLocaleString() : "Time unavailable"}`}
        />
        {fullText && <SpeechButton text={fullText} />}
      </div>

      {ungroundedCount > 0 && (
        <p role="alert">
          <StatusBadge
            level="critical"
            label={
              ungroundedCount === 1
                ? `1 of ${translation.sentences.length} sentences cites a source that is not in this document — do not rely on it`
                : `${ungroundedCount} of ${translation.sentences.length} sentences cite a source that is not in this document — do not rely on them`
            }
          />
        </p>
      )}

      <ul className="space-y-2 text-sm">
        {translation.sentences.map((sentence, index) => (
          <li key={index}>
            {verdicts[index] === "abstained" ? (
              <StatusBadge level="warning" label={sentence.text} />
            ) : verdicts[index] === "ungrounded" ? (
              <>
                <p className="text-foreground/60 line-through">{sentence.text}</p>
                <StatusBadge
                  level="critical"
                  label="Unverifiable — the quoted source does not appear in this document"
                />
              </>
            ) : (
              <>
                <p>{sentence.text}</p>
                <blockquote className="border-l-2 border-border pl-2 text-foreground/80">
                  {sentence.sourceSpan}
                </blockquote>
              </>
            )}
          </li>
        ))}
      </ul>
    </Card>
  );
}
