import type { MarketplaceItem } from '@/types';

/**
 * Generates a lightweight valid PDF Data URL for sample/preview study materials.
 */
export function generateSamplePdfDataUrl(
  title: string,
  subject: string,
  description: string
): string {
  const sanitize = (str: string) =>
    str
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^\w\s.,:-]/gi, '');

  const cleanTitle = sanitize(title).slice(0, 60);
  const cleanSubject = sanitize(subject).slice(0, 40);
  const cleanDesc = sanitize(description).slice(0, 80);

  const streamBody = `BT
/F1 18 Tf
50 720 Td
(QUANTALY EDTECH - MATERIALE DI STUDIO) Tj
0 -30 Td
/F1 14 Tf
(Materia: ${cleanSubject}) Tj
0 -25 Td
(Titolo: ${cleanTitle}) Tj
0 -25 Td
/F1 11 Tf
(Sbloccato ed Inserito nei Materiali di Studio) Tj
0 -20 Td
(Descrizione: ${cleanDesc}) Tj
0 -30 Td
(Certificazione Quantaly EdTech) Tj
ET`;

  const pdfContent = `%PDF-1.4
1 0 obj <</Type /Catalog /Pages 2 0 R>> endobj
2 0 obj <</Type /Pages /Kids [3 0 R] /Count 1>> endobj
3 0 obj <</Type /Page /Parent 2 0 R /Resources <</Font <</F1 4 0 R>>>> /MediaBox [0 0 612 792] /Contents 5 0 R>> endobj
4 0 obj <</Type /Font /Subtype /Type1 /BaseFont /Helvetica>> endobj
5 0 obj <</Length ${streamBody.length}>> stream
${streamBody}
endstream
endobj
xref
0 6
0000000000 65535 f 
0000000009 00000 n 
0000000058 00000 n 
0000000115 00000 n 
0000000244 00000 n 
0000000312 00000 n 
trailer <</Size 6 /Root 1 0 R>>
startxref
640
%%EOF`;

  try {
    return `data:application/pdf;base64,${btoa(pdfContent)}`;
  } catch {
    return '';
  }
}

export function triggerPdfDownload(item: MarketplaceItem): void {
  const dataUrl =
    item.pdfDataUrl || generateSamplePdfDataUrl(item.title, item.subject, item.description);
  if (!dataUrl) return;

  const fileName = item.pdfFileName || `${item.title.replace(/\s+/g, '_')}.pdf`;
  const link = document.createElement('a');
  link.href = dataUrl;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}
