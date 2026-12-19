// Receipt PDF on the phone / browser (no server): the receipt on screen is drawn with
// html2canvas and placed on an A5 page with jsPDF. Both are loaded only when needed.

const A5 = { width: 148, height: 210 }; // mm
const MARGIN = 8;

// PDF (Blob) of a page element
export async function elementToPdfBlob(element) {
  const [{ default: html2canvas }, { jsPDF }] = await Promise.all([import('html2canvas'), import('jspdf')]);
  if (document.fonts?.ready) await document.fonts.ready; // Telugu font must be loaded first

  const canvas = await html2canvas(element, { scale: 2, backgroundColor: '#ffffff', useCORS: true, logging: false });
  const pdf = new jsPDF({ unit: 'mm', format: 'a5', orientation: 'portrait' });

  // Fit inside the page, keep the shape
  let width = A5.width - MARGIN * 2;
  let height = (canvas.height * width) / canvas.width;
  if (height > A5.height - MARGIN * 2) {
    height = A5.height - MARGIN * 2;
    width = (canvas.width * height) / canvas.height;
  }
  pdf.addImage(canvas.toDataURL('image/png'), 'PNG', (A5.width - width) / 2, MARGIN, width, height);
  return pdf.output('blob');
}

export function downloadBlob(blob, fileName) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

// Share the PDF (WhatsApp etc.) where the phone supports sharing files; otherwise download it.
// Returns 'shared', 'downloaded' or 'cancelled'.
export async function sharePdf(blob, fileName, title) {
  const file = new File([blob], fileName, { type: 'application/pdf' });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title });
      return 'shared';
    } catch (err) {
      if (err?.name === 'AbortError') return 'cancelled';
      throw err;
    }
  }
  downloadBlob(blob, fileName);
  return 'downloaded';
}
