export interface PageMarginMm {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export const PRINT_PAGE_LAYOUT: Record<'Standard' | 'Narrow' | 'Wide', PageMarginMm> = {
  Standard: { top: 18, right: 20, bottom: 25, left: 20 },
  Narrow: { top: 12, right: 12, bottom: 12, left: 12 },
  Wide: { top: 25, right: 25, bottom: 28, left: 25 },
};

async function registerNotoSansFont(pdf: any) {
  try {
    const [regularRes, boldRes] = await Promise.all([
      fetch('/fonts/NotoSans-Regular.ttf'),
      fetch('/fonts/NotoSans-Bold.ttf'),
    ]);
    if (!regularRes.ok) throw new Error('NotoSans font not found');

    const toBase64 = (buf: ArrayBuffer) => {
      const bytes = new Uint8Array(buf);
      let binary = '';
      const chunk = 0x8000;
      for (let i = 0; i < bytes.length; i += chunk) {
        binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
      }
      return btoa(binary);
    };

    pdf.addFileToVFS('NotoSans-Regular.ttf', toBase64(await regularRes.arrayBuffer()));
    pdf.addFont('NotoSans-Regular.ttf', 'NotoSans', 'normal');

    if (boldRes.ok) {
      pdf.addFileToVFS('NotoSans-Bold.ttf', toBase64(await boldRes.arrayBuffer()));
      pdf.addFont('NotoSans-Bold.ttf', 'NotoSans', 'bold');
    }

    pdf.setFont('NotoSans', 'normal');
  } catch {
    // Fallback cleanly to default PDF font
  }
}

export function collectManualBreakCanvasYs(paperEl: HTMLElement | null, canvasHeight: number): number[] {
  if (!paperEl || canvasHeight < 20) return [];
  const normH = Math.max(1, paperEl.scrollHeight || paperEl.offsetHeight);
  const sy = canvasHeight / normH;
  const pr = paperEl.getBoundingClientRect();
  const ys = Array.from(paperEl.querySelectorAll('.psg-manual-page-break[data-page-break="1"]'))
    .map((node) => {
      const nr = node.getBoundingClientRect();
      const mid = nr.top - pr.top + paperEl.scrollTop + nr.height / 2;
      return Math.round(mid * sy);
    })
    .filter((y) => y > 20 && y < canvasHeight - 20)
    .sort((a, b) => a - b);

  const dedup: number[] = [];
  for (const y of ys) {
    if (dedup.length === 0 || y - dedup[dedup.length - 1] > 30) dedup.push(y);
  }
  return dedup;
}

export function findBestHorizontalCut(
  canvas: HTMLCanvasElement,
  winStart: number,
  winEnd: number,
  left: number,
  right: number,
  idealY: number
): number {
  const ctx = canvas.getContext('2d');
  if (!ctx || winEnd < winStart) return Math.min(idealY, canvas.height);
  const w = Math.max(1, right - left);
  const h = winEnd - winStart + 1;
  let imageData: ImageData;
  try {
    imageData = ctx.getImageData(left, winStart, w, h);
  } catch {
    return Math.min(idealY, canvas.height);
  }
  const d = imageData.data;
  const ink: number[] = [];
  for (let row = 0; row < h; row++) {
    let c = 0;
    const base = row * w * 4;
    for (let col = 0; col < w; col++) {
      const i = base + col * 4;
      const lum = 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2];
      if (lum < 248) c++;
    }
    ink.push(c);
  }
  const minI = Math.min(...ink);
  const thresh = Math.max(minI * 1.12, minI + Math.max(6, Math.floor(w * 0.004)));
  let bestAbs = Math.min(idealY, canvas.height);
  let bestDist = Infinity;
  for (let row = 0; row < h; row++) {
    if (ink[row] <= thresh) {
      const abs = winStart + row;
      const dist = Math.abs(abs - idealY);
      if (dist < bestDist) {
        bestDist = dist;
        bestAbs = abs;
      }
    }
  }
  return Math.min(canvas.height, Math.max(winStart + 1, bestAbs));
}

function embedTextLayer(
  pdf: any,
  el: HTMLElement,
  opts: {
    pageOffsetPx: number;
    pageHeightPx: number;
    domToMm: number;
    marginLeft: number;
    marginTop: number;
    usableW: number;
  }
) {
  const { pageOffsetPx, pageHeightPx, domToMm, marginLeft, marginTop, usableW } = opts;
  const elRect = el.getBoundingClientRect();
  const zoomX = elRect.width > 0 ? elRect.width / Math.max(1, el.offsetWidth) : 1;
  const zoomY = elRect.height > 0 ? elRect.height / Math.max(1, el.offsetHeight) : 1;
  const normX = zoomX > 0 ? 1 / zoomX : 1;
  const normY = zoomY > 0 ? 1 / zoomY : 1;
  const sliceBottom = pageOffsetPx + pageHeightPx;
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  let node: Node | null;

  let restoreGraphics = false;
  try {
    const GState = pdf.constructor?.GState;
    if (GState && typeof pdf.setGState === 'function') {
      pdf.saveGraphicsState();
      pdf.setGState(new GState({ opacity: 0 }));
      restoreGraphics = true;
    }
  } catch {}

  while ((node = walker.nextNode())) {
    const raw = node.textContent || '';
    if (!raw.trim()) continue;
    const parent = node.parentElement;
    if (!parent) continue;
    if (parent.closest('.wm-image-layer, .wm-text-layer, .wm-image-inner, .wm-img')) continue;
    const style = window.getComputedStyle(parent);
    if (style.display === 'none' || style.visibility === 'hidden' || parseFloat(style.opacity || '1') === 0) continue;

    const range = document.createRange();
    range.selectNodeContents(node);
    const rects = Array.from(range.getClientRects());
    for (let i = 0; i < rects.length; i++) {
      const rect = rects[i];
      if (rect.width <= 0 || rect.height <= 0) continue;
      const relX = (rect.left - elRect.left) * normX;
      const relY = (rect.top - elRect.top) * normY;
      if (relY + rect.height * normY < pageOffsetPx || relY > sliceBottom) continue;

      const text = i === 0 ? raw : ' ';
      const xMm = marginLeft + relX * domToMm;
      const yMm = marginTop + (relY - pageOffsetPx) * domToMm;
      const fontSizeMm = Math.max(1.6, (parseFloat(style.fontSize) || 12) * normY * domToMm * 0.85);
      const fontSizePt = fontSizeMm * 2.83465;
      const isBold = Number(style.fontWeight) >= 600 || String(style.fontWeight).toLowerCase() === 'bold';
      try {
        pdf.setFont('NotoSans', isBold ? 'bold' : 'normal');
      } catch {}
      pdf.setFontSize(fontSizePt);
      const x = Math.min(marginLeft + usableW, Math.max(marginLeft, xMm));
      const y = yMm + fontSizeMm * 0.8;
      try {
        pdf.text(text, x, y, { renderingMode: 'invisible' });
      } catch {}
    }
  }

  if (restoreGraphics) {
    try {
      pdf.restoreGraphicsState();
    } catch {}
  }
}

export async function downloadSearchableLetterPDF(opts: {
  paperEl: HTMLElement | null;
  quality?: number;
  scale?: number;
  pageMargin?: PageMarginMm;
  fileName?: string;
}) {
  const { paperEl, quality = 0.92, scale = 2.0, pageMargin, fileName = 'official-letter.pdf' } = opts;
  if (!paperEl) throw new Error('Letter preview element not found');

  const [{ default: html2canvas }, jspdfMod] = await Promise.all([
    import('html2canvas'),
    import('jspdf'),
  ]);
  const { jsPDF } = jspdfMod;

  const safeScale = Math.max(1.25, Number(scale) || 2.0);
  const jpegQuality = Math.min(0.98, Math.max(0.6, Number(quality) || 0.92));

  const canvas = await html2canvas(paperEl, {
    scale: safeScale,
    useCORS: true,
    backgroundColor: '#ffffff',
    onclone(doc) {
      doc.querySelectorAll('.virtual-page-break-guides, .no-print-in-pdf').forEach((node) => {
        (node as HTMLElement).style.display = 'none';
      });
    },
  });

  const pdf = new jsPDF('p', 'mm', 'a4');
  await registerNotoSansFont(pdf);

  const pageW = pdf.internal.pageSize.getWidth();
  const pageH = pdf.internal.pageSize.getHeight();
  const margin = pageMargin || PRINT_PAGE_LAYOUT.Standard;
  const usableW = pageW - margin.left - margin.right;
  const usableH = pageH - margin.top - margin.bottom;

  const imgHTotalMm = (canvas.height * usableW) / canvas.width;
  const slicePxIdeal = Math.max(1, Math.round((usableH / imgHTotalMm) * canvas.height));
  const searchRadius = Math.max(28, Math.min(120, Math.round(slicePxIdeal * 0.07)));
  const scanLeft = Math.floor(canvas.width * 0.07);
  const scanRight = Math.ceil(canvas.width * 0.93);

  const manualCutYs = collectManualBreakCanvasYs(paperEl, canvas.height);
  let manualCutIdx = 0;

  const sliceCanvas = document.createElement('canvas');
  const sctx = sliceCanvas.getContext('2d');
  if (!sctx) throw new Error('Canvas context unavailable');

  let offsetY = 0;
  let first = true;
  const domToCanvas = canvas.width / Math.max(1, paperEl.offsetWidth);
  const domToMm = usableW / Math.max(1, paperEl.offsetWidth);

  while (offsetY < canvas.height - 1) {
    if (!first) pdf.addPage();
    first = false;

    while (manualCutIdx < manualCutYs.length && manualCutYs[manualCutIdx] <= offsetY + 8) manualCutIdx++;
    const remaining = canvas.height - offsetY;
    if (remaining <= 2) break;

    let sliceEnd: number;
    if (remaining <= slicePxIdeal) {
      sliceEnd = canvas.height;
    } else {
      const idealEnd = offsetY + slicePxIdeal;
      const nextManual = manualCutYs[manualCutIdx];
      const useManual = nextManual != null && nextManual > offsetY + 24 && nextManual <= offsetY + Math.floor(slicePxIdeal * 1.45);
      if (useManual) {
        const w0 = Math.max(offsetY + 12, nextManual - 22);
        const w1 = Math.min(canvas.height - 1, nextManual + 22);
        sliceEnd = findBestHorizontalCut(canvas, w0, w1, scanLeft, scanRight, nextManual);
        while (manualCutIdx < manualCutYs.length && manualCutYs[manualCutIdx] <= sliceEnd + 8) manualCutIdx++;
      } else {
        const winStart = Math.max(offsetY + 24, idealEnd - searchRadius);
        const winEnd = Math.min(canvas.height - 1, idealEnd + searchRadius);
        sliceEnd = findBestHorizontalCut(canvas, winStart, winEnd, scanLeft, scanRight, idealEnd);
        if (sliceEnd <= offsetY + 20 || sliceEnd > canvas.height) sliceEnd = Math.min(canvas.height, idealEnd);
      }
    }

    const thisH = sliceEnd - offsetY;
    if (thisH <= 0) break;
    const destHmm = (thisH / canvas.height) * imgHTotalMm;

    sliceCanvas.width = canvas.width;
    sliceCanvas.height = thisH;
    sctx.fillStyle = '#ffffff';
    sctx.fillRect(0, 0, sliceCanvas.width, sliceCanvas.height);
    sctx.drawImage(canvas, 0, offsetY, canvas.width, thisH, 0, 0, canvas.width, thisH);

    pdf.addImage(sliceCanvas.toDataURL('image/jpeg', jpegQuality), 'JPEG', margin.left, margin.top, usableW, destHmm);

    embedTextLayer(pdf, paperEl, {
      pageOffsetPx: offsetY / domToCanvas,
      pageHeightPx: thisH / domToCanvas,
      domToMm,
      marginLeft: margin.left,
      marginTop: margin.top,
      usableW,
    });

    if (sliceEnd >= canvas.height) break;
    offsetY = sliceEnd;
  }

  pdf.save(fileName.endsWith('.pdf') ? fileName : `${fileName}.pdf`);
}

function htmlToPlainLines(html: string): Array<{ text: string; bold?: boolean; italic?: boolean; align?: 'center' | 'right' | 'left' | 'justify'; isList?: boolean }> {
  if (typeof document === 'undefined') {
    const text = String(html || '')
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<\/p>/gi, '\n')
      .replace(/<[^>]+>/g, '')
      .trim();
    return text.split('\n').map((t) => ({ text: t }));
  }

  const container = document.createElement('div');
  container.innerHTML = html || '';
  const blocks: Array<{ text: string; bold?: boolean; italic?: boolean; align?: 'center' | 'right' | 'left' | 'justify'; isList?: boolean }> = [];

  container.childNodes.forEach((node) => {
    if (node.nodeType === Node.TEXT_NODE) {
      const t = (node.textContent || '').trim();
      if (t) blocks.push({ text: t, align: 'justify' });
      return;
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return;
    const el = node as HTMLElement;
    const tag = el.tagName.toLowerCase();

    if (tag === 'ul' || tag === 'ol') {
      el.querySelectorAll('li').forEach((li, idx) => {
        const prefix = tag === 'ol' ? `${idx + 1}. ` : '• ';
        const text = `${prefix}${(li.innerText || li.textContent || '').trim()}`;
        if (text.trim()) blocks.push({ text, isList: true, align: 'justify' });
      });
      return;
    }

    if (tag === 'table') {
      el.querySelectorAll('tr').forEach((tr) => {
        const cells = Array.from(tr.querySelectorAll('th, td')).map((c) => (c.textContent || '').trim());
        if (cells.some(Boolean)) blocks.push({ text: cells.join('  |  '), align: 'left' });
      });
      return;
    }

    const alignStyle = (el.style?.textAlign || '').toLowerCase();
    const align: 'center' | 'right' | 'left' | 'justify' =
      alignStyle === 'center' || alignStyle === 'right' || alignStyle === 'left' || alignStyle === 'justify'
        ? alignStyle
        : 'justify';

    const rawText = (el.innerText || el.textContent || '').replace(/\r/g, '');
    const isWholeBold = Boolean(el.querySelector('b, strong') && (el.querySelector('b, strong')?.textContent || '').trim() === rawText.trim());
    const isWholeItalic = Boolean(el.querySelector('i, em') && (el.querySelector('i, em')?.textContent || '').trim() === rawText.trim());

    rawText.split('\n').forEach((line) => {
      if (line.trim()) {
        blocks.push({ text: line.trim(), bold: isWholeBold, italic: isWholeItalic, align });
      }
    });
  });

  return blocks.length ? blocks : [{ text: '' }];
}

export function buildPlainLetterText(opts: {
  orgHeaderLines: string[];
  letterNo?: string;
  letterDate?: string;
  bodyHtml: string;
  senderName?: string;
  designation?: string;
  enclosures?: string;
  copyTo?: string;
}): string {
  const parts: string[] = [];
  if (opts.orgHeaderLines.length) parts.push(opts.orgHeaderLines.join('\n'));
  const metaLine = [
    opts.letterNo?.trim() ? `No: ${opts.letterNo.trim()}` : '',
    opts.letterDate?.trim() ? `Date: ${opts.letterDate.trim()}` : '',
  ]
    .filter(Boolean)
    .join('    |    ');
  if (metaLine) parts.push(metaLine);

  const bodyLines = htmlToPlainLines(opts.bodyHtml).map((b) => b.text).join('\n\n');
  if (bodyLines) parts.push(bodyLines);

  const sigLines = [opts.senderName?.trim()?.toUpperCase(), opts.designation?.trim()].filter(Boolean);
  if (sigLines.length) parts.push(sigLines.join('\n'));

  if (opts.enclosures?.trim()) parts.push(`Encl: ${opts.enclosures.trim()}`);
  if (opts.copyTo?.trim()) parts.push(`Copy to: ${opts.copyTo.trim()}`);
  return parts.join('\n\n').trim();
}

export async function downloadLetterDocx(opts: {
  orgHeaderLines: string[];
  letterNo?: string;
  letterDate?: string;
  bodyHtml: string;
  senderName?: string;
  designation?: string;
  enclosures?: string;
  copyTo?: string;
  fontFamily?: string;
  fileName?: string;
}) {
  const fileName = opts.fileName || 'official-letter.docx';
  const font = opts.fontFamily || 'Times New Roman';

  try {
    const { Document, Packer, Paragraph, TextRun, AlignmentType, BorderStyle } = await import('docx');
    const children: any[] = [];

    for (const line of opts.orgHeaderLines) {
      if (!line.trim()) continue;
      children.push(
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { after: 60 },
          children: [new TextRun({ text: line.trim(), bold: true, size: 26, font })],
        })
      );
    }

    if (opts.orgHeaderLines.length) {
      children.push(
        new Paragraph({
          spacing: { after: 140 },
          border: { bottom: { color: '333333', size: 6, style: BorderStyle.SINGLE, space: 4 } },
          children: [new TextRun('')],
        })
      );
    }

    const metaText = [
      opts.letterNo?.trim() ? `No: ${opts.letterNo.trim()}` : '',
      opts.letterDate?.trim() ? `Date: ${opts.letterDate.trim()}` : '',
    ]
      .filter(Boolean)
      .join('                    ');
    if (metaText) {
      children.push(
        new Paragraph({
          spacing: { after: 180 },
          children: [new TextRun({ text: metaText, bold: true, size: 22, font })],
        })
      );
    }

    const blocks = htmlToPlainLines(opts.bodyHtml);
    const alignMap = {
      left: AlignmentType.LEFT,
      center: AlignmentType.CENTER,
      right: AlignmentType.RIGHT,
      justify: AlignmentType.JUSTIFIED,
    };

    for (const b of blocks) {
      children.push(
        new Paragraph({
          alignment: alignMap[b.align || 'justify'],
          spacing: { after: 130, line: 276 },
          indent: b.isList ? { left: 360 } : undefined,
          children: [
            new TextRun({
              text: b.text,
              bold: b.bold,
              italics: b.italic,
              size: 24,
              font,
            }),
          ],
        })
      );
    }

    if (opts.senderName?.trim() || opts.designation?.trim()) {
      children.push(new Paragraph({ children: [new TextRun('')] }));
      if (opts.senderName?.trim()) {
        children.push(
          new Paragraph({
            alignment: AlignmentType.RIGHT,
            spacing: { after: 40 },
            children: [new TextRun({ text: opts.senderName.trim().toUpperCase(), bold: true, size: 24, font })],
          })
        );
      }
      if (opts.designation?.trim()) {
        children.push(
          new Paragraph({
            alignment: AlignmentType.RIGHT,
            spacing: { after: 180 },
            children: [new TextRun({ text: opts.designation.trim(), italics: true, size: 22, font })],
          })
        );
      }
    }

    if (opts.enclosures?.trim()) {
      children.push(
        new Paragraph({
          spacing: { after: 60 },
          children: [
            new TextRun({ text: 'Encl: ', bold: true, size: 22, font }),
            new TextRun({ text: opts.enclosures.trim(), size: 22, font }),
          ],
        })
      );
    }
    if (opts.copyTo?.trim()) {
      children.push(
        new Paragraph({
          spacing: { after: 60 },
          children: [
            new TextRun({ text: 'Copy to: ', bold: true, size: 22, font }),
            new TextRun({ text: opts.copyTo.trim(), size: 22, font }),
          ],
        })
      );
    }

    const doc = new Document({
      sections: [
        {
          properties: {
            page: {
              margin: { top: 1000, right: 1100, bottom: 1200, left: 1100 },
            },
          },
          children,
        },
      ],
    });

    const blob = await Packer.toBlob(doc);
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName.endsWith('.docx') ? fileName : `${fileName}.docx`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 15000);
  } catch {
    // Graceful RTF fallback
    const plain = buildPlainLetterText(opts);
    const escapeRtf = (s: string) =>
      String(s || '')
        .replace(/\\/g, '\\\\')
        .replace(/\{/g, '\\{')
        .replace(/\}/g, '\\}')
        .replace(/\r?\n/g, '\\par\n')
        .replace(/[\u0080-\uFFFF]/g, (ch) => `\\u${ch.charCodeAt(0)}?`);
    const rtf = `{\\rtf1\\ansi\\deff0{\\fonttbl{\\f0 ${font};}}\\viewkind4\\uc1\\pard\\f0\\fs24 ${escapeRtf(plain)}}`;
    const blob = new Blob([rtf], { type: 'application/rtf' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName.replace(/\.docx$/i, '') + '.rtf';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 15000);
  }
}
