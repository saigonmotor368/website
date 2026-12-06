import html2canvas from 'html2canvas';
import jsPDF from 'jspdf';

const captureQuoteCanvas = async (elementId: string, scale = 2) => {
  const element = document.getElementById(elementId);
  if (!element) {
    console.error(`Element with id ${elementId} not found`);
    return null;
  }

  try {
    element.classList.add('pdf-exporting');

    const canvas = await html2canvas(element, {
      scale,
      useCORS: true,
      logging: false,
      backgroundColor: '#ffffff',
      windowWidth: Math.max(1024, element.scrollWidth),
    });

    return canvas;
  } catch (error) {
    console.error('Error rendering quote:', error);
    return null;
  } finally {
    element.classList.remove('pdf-exporting');
  }
};

export const generateQuotePdf = async (elementId: string, filename: string = 'BaoGia_SaigonMotor.pdf') => {
  try {
    const canvas = await captureQuoteCanvas(elementId, 2);
    if (!canvas) return false;

    // Khổ A4 (210 x 297 mm)
    const pdf = new jsPDF({
      orientation: 'portrait',
      unit: 'mm',
      format: 'a4',
      compress: true,
    });

    const pdfWidth = pdf.internal.pageSize.getWidth();
    const pdfHeight = pdf.internal.pageSize.getHeight();
    
    // Margin 10mm
    const margin = 10;
    const contentWidth = pdfWidth - (margin * 2);
    const printableHeight = pdfHeight - margin * 2;
    const pixelsPerMm = canvas.width / contentWidth;
    const pagePixels = Math.floor(printableHeight * pixelsPerMm);
    const element = document.getElementById(elementId)!;
    const bounds = element.getBoundingClientRect();
    const ratio = canvas.width / bounds.width;
    const rows = Array.from(element.querySelectorAll('tr, [data-pdf-keep]')).map(row => {
      const rect = row.getBoundingClientRect();
      return { top: Math.floor((rect.top - bounds.top) * ratio), bottom: Math.ceil((rect.bottom - bounds.top) * ratio) };
    });

    // Crop each page so content cannot paint into adjacent pages' white margins.
    // Move a row to the next page when it would otherwise be cut in half.
    let offset = 0;
    let pageIndex = 0;
    while (offset < canvas.height) {
      let end = Math.min(offset + pagePixels, canvas.height);
      const crossingRow = rows.find(row => row.top < end && row.bottom > end && row.top > offset);
      if (crossingRow) end = crossingRow.top;
      const pageCanvas = document.createElement('canvas');
      pageCanvas.width = canvas.width;
      pageCanvas.height = end - offset;
      const context = pageCanvas.getContext('2d');
      if (!context) return false;
      context.drawImage(canvas, 0, offset, canvas.width, end - offset, 0, 0, canvas.width, end - offset);
      if (pageIndex > 0) pdf.addPage();
      pdf.addImage(pageCanvas.toDataURL('image/jpeg', 0.96), 'JPEG', margin, margin, contentWidth, pageCanvas.height / pixelsPerMm);
      offset = end;
      pageIndex += 1;
      pageCanvas.width = pageCanvas.height = 0;
    }
    if (pageIndex > 1) {
      for (let page = 1; page <= pageIndex; page += 1) {
        pdf.setPage(page);
        pdf.setFontSize(9);
        pdf.setTextColor(97, 115, 107);
        pdf.text(`${page} / ${pageIndex}`, pdfWidth / 2, pdfHeight - 5, { align: 'center' });
      }
    }
    
    pdf.save(filename);
    return true;
  } catch (error) {
    console.error('Error generating PDF:', error);
    return false;
  }
};

export const generateQuoteImage = async (
  elementId: string,
  filename: string = 'BaoGia_SaigonMotor.jpg'
) => {
  try {
    const canvas = await captureQuoteCanvas(elementId);
    if (!canvas) return false;

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/jpeg', 0.94)
    );
    if (!blob) return false;

    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    return true;
  } catch (error) {
    console.error('Error generating quote image:', error);
    return false;
  }
};
