// Prints where the text sits in a PDF, with every letter shown as x and every digit as 9,
// so a statement's layout can be studied without revealing what is in it.
// Column headings and common statement words are kept.
// Use: node scripts/pdf-layout.mjs <file.pdf>
import { readFile } from 'node:fs/promises';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

const KEEP = /^(date|value|txn|transaction|transactions|description|narration|particulars|details?|amount|balance|debit|credit|withdrawals?|deposits?|ref|no|chq|cheque|beginning|opening|ending|closing|through|to|from|upi|id|paid|received|page|of|cr|dr)$/i;
const mask = (s) => s.replace(/[A-Za-z]+|\d/g, (w) => (KEEP.test(w) ? w : w.replace(/[A-Za-z]/g, 'x').replace(/\d/g, '9')));

const pdf = await getDocument({ data: new Uint8Array(await readFile(process.argv[2])), verbosity: 0 }).promise;
for (let n = 1; n <= pdf.numPages; n++) {
  const { items } = await (await pdf.getPage(n)).getTextContent();
  console.log(`-- page ${n}`);
  for (const i of items) {
    if (i.str?.trim()) console.log(Math.round(i.transform[5]), Math.round(i.transform[4]), `w${Math.round(i.width)}`, mask(i.str));
  }
}
