// The offer as a ready PDF file. The phone's own "print to PDF" adds margins of its own and
// spills every sheet onto a blank page, so the file is assembled here: one sheet, one page.
import html2canvas from 'html2canvas-pro';
import { jsPDF } from 'jspdf';

const WIDTH = 210;
const HEIGHT = 297;

/** Every `.gz-offer-page` of the sheet as an A4 page; links stay clickable. */
export async function sheetPdf(sheet, name) {
  const doc = new jsPDF({ unit: 'mm', format: 'a4', compress: true });
  const pages = [...sheet.querySelectorAll('.gz-offer-page')];
  for (const [index, page] of pages.entries()) {
    if (!sheet.isConnected) return null;
    const canvas = await html2canvas(page, {
      scale: 2,
      backgroundColor: '#ffffff',
      logging: false,
      windowWidth: 1000,
      // Only the offer is needed, not the configurator behind it.
      ignoreElements: (el) => el.parentElement === document.body && el !== sheet,
      // On the phone the page is shown scaled down; on paper it is drawn full size.
      onclone: (_, copy) => Object.assign(copy.style, { transform: 'none', margin: '0', boxShadow: 'none' })
    });
    if (index) doc.addPage();
    // The sheet is a hair shorter than A4 (794 × 1121), so it is placed by its own proportions.
    doc.addImage(canvas.toDataURL('image/jpeg', 0.92), 'JPEG', 0, 0, WIDTH, Math.min(HEIGHT, (WIDTH * canvas.height) / canvas.width));
    const box = page.getBoundingClientRect();
    const mm = WIDTH / box.width;
    for (const link of page.querySelectorAll('a[href]')) {
      for (const r of link.getClientRects()) doc.link((r.left - box.left) * mm, (r.top - box.top) * mm, r.width * mm, r.height * mm, { url: link.href });
    }
    canvas.width = canvas.height = 0; // iPhone keeps a small budget of canvas memory
  }
  return new File([doc.output('blob')], name, { type: 'application/pdf' });
}

/** On a phone the share menu (save to Files, send to the client); elsewhere a download. */
export async function deliver(file) {
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return;
    } catch (error) {
      if (error.name === 'AbortError') return;
    }
  }
  const link = document.createElement('a');
  link.href = URL.createObjectURL(file);
  link.download = file.name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 60000);
}
