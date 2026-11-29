/**
 * Client-side PDF text extraction.
 *
 * Deliberately narrow: this reads the text layer a PDF already carries.
 * It is not OCR. A scanned or photographed study is a bitmap with no
 * text layer, and extraction returns nothing — which this module reports
 * as a distinct outcome ("no-text-layer") rather than as an empty
 * success, so the caller can say why instead of silently handing the
 * professional a blank textarea.
 *
 * The extracted text is a *draft for a human to check*, never an
 * authoritative transcription: PDF text layers lose table structure and
 * reading order routinely, and a lab report is mostly tables. Nothing
 * here writes to the record; it only fills a field the professional then
 * reviews and seals.
 */

export const PDF_MAX_BYTES = 10 * 1024 * 1024;

export type PdfExtraction =
  | { ok: true; text: string; pages: number }
  | { ok: false; reason: "too-large" | "not-a-pdf" | "no-text-layer" | "unreadable" };

/**
 * pdf.js ships its worker as a separate file. Loading it from the local
 * bundle (not a CDN) keeps extraction fully offline: a document being
 * transcribed must not require a network fetch, and must not reach a
 * third-party host.
 */
async function loadPdfjs() {
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = new URL(
    "pdfjs-dist/build/pdf.worker.min.mjs",
    import.meta.url,
  ).toString();
  return pdfjs;
}

export async function extractPdfText(file: File): Promise<PdfExtraction> {
  if (file.size > PDF_MAX_BYTES) return { ok: false, reason: "too-large" };

  let buffer: ArrayBuffer;
  try {
    buffer = await file.arrayBuffer();
  } catch {
    return { ok: false, reason: "unreadable" };
  }

  // Check the magic bytes rather than trusting the extension or the
  // browser-reported MIME type, both of which are attacker-controlled.
  const header = new TextDecoder("latin1").decode(new Uint8Array(buffer, 0, Math.min(5, buffer.byteLength)));
  if (!header.startsWith("%PDF-")) return { ok: false, reason: "not-a-pdf" };

  try {
    const pdfjs = await loadPdfjs();
    // destroy() lives on the loading task, not the document proxy; it is
    // what tears the worker down, so keep the task to release it.
    const loadingTask = pdfjs.getDocument({ data: new Uint8Array(buffer) });
    const pdf = await loadingTask.promise;
    const pages: string[] = [];
    for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
      const page = await pdf.getPage(pageNumber);
      const content = await page.getTextContent();
      const text = content.items
        .map((item) => ("str" in item ? item.str : ""))
        .join(" ")
        .replace(/[ \t]+/g, " ")
        .trim();
      if (text) pages.push(text);
    }
    const pageCount = pdf.numPages;
    await loadingTask.destroy();

    const text = pages.join("\n\n").trim();
    if (!text) return { ok: false, reason: "no-text-layer" };
    return { ok: true, text, pages: pageCount };
  } catch {
    return { ok: false, reason: "unreadable" };
  }
}

export const PDF_FAILURE_MESSAGES: Record<Extract<PdfExtraction, { ok: false }>["reason"], string> = {
  "too-large": "That PDF is larger than 10 MB. Extract the relevant pages and try again.",
  "not-a-pdf": "That file is not a PDF.",
  "no-text-layer":
    "This PDF has no text layer — it is a scan or a photograph. PUENTE does not do OCR; paste or type the relevant text instead.",
  unreadable: "Could not read that PDF. It may be encrypted or damaged.",
};
