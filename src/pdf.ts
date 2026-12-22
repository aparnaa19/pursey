// Opens a PDF on the phone and returns its text with positions. The PDF library is large,
// so it is loaded only when a file is chosen.
import type { TextItem } from './lib/statement';

export class PasswordCancelled extends Error {}

/** `askPassword` is called when the file is locked. It resolves to null if she gives up. */
export async function readPdf(
  file: File,
  askPassword: (wasWrong: boolean) => Promise<string | null>,
): Promise<TextItem[]> {
  // The "legacy" build also works on phones that are a few years old.
  const [pdfjs, worker] = await Promise.all([
    import('pdfjs-dist/legacy/build/pdf.mjs'),
    import('pdfjs-dist/legacy/build/pdf.worker.min.mjs?url'),
  ]);
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default;

  const task = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()), verbosity: 0 });
  let cancelled = false;
  // The password goes straight to the PDF library and is not kept.
  task.onPassword = (send: (password: string) => void, reason: number) => {
    void askPassword(reason === pdfjs.PasswordResponses.INCORRECT_PASSWORD).then((password) => {
      if (password === null) {
        cancelled = true;
        void task.destroy();
      } else send(password);
    });
  };

  try {
    const pdf = await task.promise;
    const items: TextItem[] = [];
    for (let page = 1; page <= pdf.numPages; page++) {
      const sheet = await pdf.getPage(page);
      const { height } = sheet.getViewport({ scale: 1 });
      for (const item of (await sheet.getTextContent()).items) {
        if ('str' in item && item.str.trim()) {
          items.push({ page, x: item.transform[4], y: height - item.transform[5], width: item.width, text: item.str });
        }
      }
    }
    return items;
  } catch (error) {
    throw cancelled ? new PasswordCancelled() : error;
  } finally {
    void task.destroy();
  }
}
