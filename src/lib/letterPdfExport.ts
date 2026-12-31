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

function arrayBufferToBase64(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf);
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

async function registerUnicodeFonts(pdf: any): Promise<{ hasDevanagari: boolean; hasLatin: boolean }> {
  let hasLatin = false;
  let hasDevanagari = false;

  try {
    const [regularRes, boldRes] = await Promise.all([
      fetch('/fonts/NotoSans-Regular.ttf'),
      fetch('/fonts/NotoSans-Bold.ttf'),
    ]);
    if (regularRes.ok) {
      pdf.addFileToVFS('NotoSans-Regular.ttf', arrayBufferToBase64(await regularRes.arrayBuffer()));
      pdf.addFont('NotoSans-Regular.ttf', 'NotoSans', 'normal');
      hasLatin = true;
    }
    if (boldRes.ok) {
      pdf.addFileToVFS('NotoSans-Bold.ttf', arrayBufferToBase64(await boldRes.arrayBuffer()));
      pdf.addFont('NotoSans-Bold.ttf', 'NotoSans', 'bold');
    }
    if (hasLatin) pdf.setFont('NotoSans', 'normal');
  } catch {
    hasLatin = false;
  }

  try {
    const devRes = await fetch('/fonts/NotoSansDevanagari-Regular.ttf');
    if (devRes.ok) {
      const buf = await devRes.arrayBuffer();
      if (buf.byteLength > 20000) {
        pdf.addFileToVFS('NotoSansDevanagari-Regular.ttf', arrayBufferToBase64(buf));
        pdf.addFont('NotoSansDevanagari-Regular.ttf', 'NotoSansDevanagari', 'normal');
        hasDevanagari = true;
      }
    }
  } catch {
    hasDevanagari = false;
  }

  return { hasLatin, hasDevanagari };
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

const DEVANAGARI_RE = /[\u0900-\u097F]/;

function embedWordByWordTextLayer(
  pdf: any,
  el: HTMLElement,
  opts: {
    pageOffsetPx: number;
    pageHeightPx: number;
    domToMm: number;
    pageW: number;
    hasLatin: boolean;
    hasDevanagari: boolean;
  }
) {
  const { pageOffsetPx, pageHeightPx, domToMm, pageW, hasLatin, hasDevanagari } = opts;
  const elRect = el.getBoundingClientRect();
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

  const tokenRegex = /\S+/g;
  const range = document.createRange();

  while ((node = walker.nextNode())) {
    const raw = node.textContent || '';
    if (!raw.trim()) continue;
    const parent = node.parentElement;
    if (!parent) continue;
    if (parent.closest('.wm-image-layer, .wm-text-layer, .wm-image-inner, .wm-img, .virtual-page-break-guides, .no-print-in-pdf')) {
      continue;
    }
    const style = window.getComputedStyle(parent);
    if (style.display === 'none' || style.visibility === 'hidden' || parseFloat(style.opacity || '1') === 0) {
      continue;
    }

    const cssFontSizePx = parseFloat(style.fontSize) || 16;
    const fontSizeMm = Math.max(1.5, cssFontSizePx * domToMm);
    const fontSizePt = Math.max(4, fontSizeMm * 2.83465);
    const isBold = Number(style.fontWeight) >= 600 || String(style.fontWeight).toLowerCase() === 'bold';

    tokenRegex.lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = tokenRegex.exec(raw)) !== null) {
      const token = match[0];
      const start = match.index;
      const end = start + token.length;
      try {
        range.setStart(node, start);
        range.setEnd(node, end);
      } catch {
        continue;
      }

      const rect = range.getBoundingClientRect();
      if (rect.width <= 0.2 || rect.height <= 0.2) continue;

      const relX = rect.left - elRect.left;
      const relY = rect.top - elRect.top;
      if (relY + rect.height < pageOffsetPx - 1 || relY > sliceBottom + 1) continue;

      const xMm = Math.max(0, Math.min(pageW - 0.5, relX * domToMm));
      const yMm = (relY - pageOffsetPx) * domToMm + fontSizeMm * 0.82;
      const targetWmm = rect.width * domToMm;

      try {
        if (DEVANAGARI_RE.test(token) && hasDevanagari) {
          pdf.setFont('NotoSansDevanagari', 'normal');
        } else if (hasLatin) {
          pdf.setFont('NotoSans', isBold ? 'bold' : 'normal');
        }
        pdf.setFontSize(fontSizePt);

        let hScale = 1;
        if (typeof pdf.getTextWidth === 'function' && targetWmm > 0.4) {
          const measured = pdf.getTextWidth(token);
          if (measured > 0.1) {
            hScale = Math.max(0.55, Math.min(1.6, targetWmm / measured));
          }
        }
        pdf.text(token, xMm, yMm, {
          renderingMode: 'invisible',
          horizontalScale: hScale,
        });
      } catch {
        // Skip unsupported glyph safely
      }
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
  includePageBorder?: boolean;
  fileName?: string;
}) {
  const {
    paperEl,
    quality = 0.94,
    scale = 2.0,
    includePageBorder = false,
    fileName = 'official-letter.pdf',
  } = opts;
  if (!paperEl) throw new Error('Letter preview element not found');

  const [{ default: html2canvas }, jspdfMod] = await Promise.all([
    import('html2canvas'),
    import('jspdf'),
  ]);
  const { jsPDF } = jspdfMod;

  // Temporarily unscale wrapper so DOM rects & html2canvas capture exact 1:1 210mm A4 geometry
  const scaleWrap = paperEl.closest('.office-print-scale') as HTMLElement | null;
  const savedTransform = scaleWrap ? scaleWrap.style.transform : '';
  const savedMarginBottom = scaleWrap ? scaleWrap.style.marginBottom : '';
  const savedShadow = paperEl.style.boxShadow;
  const savedBorder = paperEl.style.border;

  try {
    if (scaleWrap) {
      scaleWrap.style.transform = 'none';
      scaleWrap.style.marginBottom = '0';
    }
    paperEl.style.boxShadow = 'none';
    paperEl.style.border = includePageBorder ? '1.5px solid #475569' : 'none';

    await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));

    const safeScale = Math.max(1.5, Math.min(3.0, Number(scale) || 2.0));
    const jpegQuality = Math.min(0.98, Math.max(0.7, Number(quality) || 0.94));

    const canvas = await html2canvas(paperEl, {
      scale: safeScale,
      useCORS: true,
      backgroundColor: '#ffffff',
      logging: false,
      onclone(doc) {
        doc.querySelectorAll('.virtual-page-break-guides, .no-print-in-pdf, .psg-manual-page-break').forEach((node) => {
          (node as HTMLElement).style.display = 'none';
        });
        const clonedPage = doc.querySelector('.office-print-page') as HTMLElement | null;
        if (clonedPage) {
          clonedPage.style.boxShadow = 'none';
          clonedPage.style.borderRadius = '0';
          clonedPage.style.margin = '0';
          clonedPage.style.border = includePageBorder ? '1.5px solid #475569' : 'none';
          (clonedPage.style as any).fontKerning = 'none';
          (clonedPage.style as any).fontVariantLigatures = 'none';
        }
        doc.querySelectorAll('.office-print-page .letter-body, .office-print-page p, .office-print-page li').forEach((node) => {
          const el = node as HTMLElement;
          el.style.wordSpacing = '0.04em';
          el.style.letterSpacing = '0.01em';
        });
      },
    });

    const pdf = new jsPDF('p', 'mm', 'a4');
    const fonts = await registerUnicodeFonts(pdf);

    const pageW = pdf.internal.pageSize.getWidth(); // 210mm
    const pageH = pdf.internal.pageSize.getHeight(); // 297mm

    // Place edge-to-edge: paperEl ALREADY includes exact CSS margins as padding — zero double margin, zero grey box!
    const imgHTotalMm = (canvas.height * pageW) / canvas.width;
    const slicePxIdeal = Math.max(1, Math.round((pageH / imgHTotalMm) * canvas.height));
    const searchRadius = Math.max(28, Math.min(120, Math.round(slicePxIdeal * 0.06)));
    const scanLeft = Math.floor(canvas.width * 0.06);
    const scanRight = Math.ceil(canvas.width * 0.94);

    const manualCutYs = collectManualBreakCanvasYs(paperEl, canvas.height);
    let manualCutIdx = 0;

    const sliceCanvas = document.createElement('canvas');
    const sctx = sliceCanvas.getContext('2d');
    if (!sctx) throw new Error('Canvas context unavailable');

    let offsetY = 0;
    let first = true;
    const unscaledWidth = Math.max(1, paperEl.offsetWidth);
    const domToCanvas = canvas.width / unscaledWidth;
    const domToMm = pageW / unscaledWidth;

    while (offsetY < canvas.height - 1) {
      if (!first) pdf.addPage();
      first = false;

      while (manualCutIdx < manualCutYs.length && manualCutYs[manualCutIdx] <= offsetY + 8) manualCutIdx++;
      const remaining = canvas.height - offsetY;
      if (remaining <= 2) break;

      let sliceEnd: number;
      if (remaining <= slicePxIdeal + 4) {
        sliceEnd = canvas.height;
      } else {
        const idealEnd = offsetY + slicePxIdeal;
        const nextManual = manualCutYs[manualCutIdx];
        const useManual =
          nextManual != null &&
          nextManual > offsetY + 24 &&
          nextManual <= offsetY + Math.floor(slicePxIdeal * 1.45);
        if (useManual) {
          const w0 = Math.max(offsetY + 12, nextManual - 22);
          const w1 = Math.min(canvas.height - 1, nextManual + 22);
          sliceEnd = findBestHorizontalCut(canvas, w0, w1, scanLeft, scanRight, nextManual);
          while (manualCutIdx < manualCutYs.length && manualCutYs[manualCutIdx] <= sliceEnd + 8) manualCutIdx++;
        } else {
          const winStart = Math.max(offsetY + 24, idealEnd - searchRadius);
          const winEnd = Math.min(canvas.height - 1, idealEnd + searchRadius);
          sliceEnd = findBestHorizontalCut(canvas, winStart, winEnd, scanLeft, scanRight, idealEnd);
          if (sliceEnd <= offsetY + 20 || sliceEnd > canvas.height) {
            sliceEnd = Math.min(canvas.height, idealEnd);
          }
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

      pdf.addImage(sliceCanvas.toDataURL('image/jpeg', jpegQuality), 'JPEG', 0, 0, pageW, Math.min(pageH, destHmm));

      embedWordByWordTextLayer(pdf, paperEl, {
        pageOffsetPx: offsetY / domToCanvas,
        pageHeightPx: thisH / domToCanvas,
        domToMm,
        pageW,
        hasLatin: fonts.hasLatin,
        hasDevanagari: fonts.hasDevanagari,
      });

      if (sliceEnd >= canvas.height) break;
      offsetY = sliceEnd;
    }

    pdf.save(fileName.endsWith('.pdf') ? fileName : `${fileName}.pdf`);
  } finally {
    if (scaleWrap) {
      scaleWrap.style.transform = savedTransform;
      scaleWrap.style.marginBottom = savedMarginBottom;
    }
    paperEl.style.boxShadow = savedShadow;
    paperEl.style.border = savedBorder;
  }
}

function getGoogleFontSpecForLanguage(lang?: string): { href: string; cssFamily: string } {
  const familyMap: Record<string, { query: string; css: string }> = {
    Gujarati: { query: 'Noto+Sans+Gujarati:wght@400;600;700', css: '"Noto Sans Gujarati"' },
    Bengali: { query: 'Noto+Sans+Bengali:wght@400;600;700', css: '"Noto Sans Bengali"' },
    Tamil: { query: 'Noto+Sans+Tamil:wght@400;600;700', css: '"Noto Sans Tamil"' },
    Telugu: { query: 'Noto+Sans+Telugu:wght@400;600;700', css: '"Noto Sans Telugu"' },
    Kannada: { query: 'Noto+Sans+Kannada:wght@400;600;700', css: '"Noto Sans Kannada"' },
    Malayalam: { query: 'Noto+Sans+Malayalam:wght@400;600;700', css: '"Noto Sans Malayalam"' },
    Punjabi: { query: 'Noto+Sans+Gurmukhi:wght@400;600;700', css: '"Noto Sans Gurmukhi"' },
    Odia: { query: 'Noto+Sans+Oriya:wght@400;600;700', css: '"Noto Sans Oriya"' },
    Urdu: { query: 'Noto+Nastaliq+Urdu:wght@400;700', css: '"Noto Nastaliq Urdu"' },
  };
  const extra = lang ? familyMap[lang] : undefined;
  const families = ['Noto+Sans+Devanagari:wght@400;600;700', 'Noto+Sans:ital,wght@0,400;0,700;1,400'];
  if (extra) families.unshift(extra.query);
  return {
    href: `https://fonts.googleapis.com/css2?${families.map((f) => `family=${f}`).join('&')}&display=swap`,
    cssFamily: extra ? `${extra.css}, "Noto Sans Devanagari"` : '"Noto Sans Devanagari"',
  };
}

export function printVectorLetterA4(opts: {
  orgHeaderLines: string[];
  logoSrc?: string;
  watermarkSrc?: string;
  watermarkText?: string;
  watermarkOpacity?: number;
  letterNo?: string;
  letterDate?: string;
  bodyHtml: string;
  senderName?: string;
  designation?: string;
  enclosures?: string;
  copyTo?: string;
  language?: string;
  priority?: string;
  fontFamily?: string;
  lineSpacing?: string;
  bodyTextAlign?: 'left' | 'center' | 'right' | 'justify';
  pageMargin?: PageMarginMm;
  includePageBorder?: boolean;
  title?: string;
}): void {
  if (typeof document === 'undefined') return;
  const margin = opts.pageMargin || PRINT_PAGE_LAYOUT.Standard;
  const wmOp = Math.max(0.03, Math.min(0.35, opts.watermarkOpacity ?? 0.1));
  const isHindi = opts.language === 'Hindi';
  const fontSpec = getGoogleFontSpecForLanguage(opts.language);
  const fontStack = `"${opts.fontFamily || 'Times New Roman'}", ${fontSpec.cssFamily}, "Kohinoor Devanagari", "Mangal", "Noto Sans", serif`;

  const esc = (s: string) =>
    String(s || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');

  const priorityHtml =
    opts.priority && opts.priority !== 'Normal'
      ? `<div class="priority-stamp">${esc(opts.priority.toUpperCase())}</div>`
      : '';

  const headerHtml =
    opts.logoSrc || opts.orgHeaderLines.length
      ? `<div class="letterhead">
          ${opts.logoSrc ? `<img src="${esc(opts.logoSrc)}" class="logo" alt="" />` : ''}
          ${opts.orgHeaderLines
            .map((line) => `<div class="${/[\u0900-\u097F]/.test(line) ? 'dept-hi' : 'dept'}">${esc(line)}</div>`)
            .join('')}
        </div>`
      : '';

  const metaHtml =
    opts.letterNo?.trim() || opts.letterDate?.trim()
      ? `<div class="meta-row">
          <span>${opts.letterNo?.trim() ? `${isHindi ? 'पत्रांक' : 'No'}: ${esc(opts.letterNo.trim())}` : ''}</span>
          <span>${opts.letterDate?.trim() ? `${isHindi ? 'दिनांक' : 'Date'}: ${esc(opts.letterDate.trim())}` : ''}</span>
        </div>`
      : '';

  const sigHtml =
    opts.senderName?.trim() || opts.designation?.trim()
      ? `<div class="sig">
          ${opts.senderName?.trim() ? `<div class="sig-name">${esc(opts.senderName.trim().toUpperCase())}</div>` : ''}
          ${opts.designation?.trim() ? `<div class="sig-desig">${esc(opts.designation.trim())}</div>` : ''}
        </div>`
      : '';

  const extrasHtml =
    opts.enclosures?.trim() || opts.copyTo?.trim()
      ? `<div class="extras">
          ${opts.enclosures?.trim() ? `<div><b>${isHindi ? 'संलग्नक' : 'Encl'}:</b> ${esc(opts.enclosures.trim()).replace(/\n/g, '<br>')}</div>` : ''}
          ${opts.copyTo?.trim() ? `<div style="margin-top:4px;"><b>${isHindi ? 'प्रतिलिपि' : 'Copy to'}:</b> ${esc(opts.copyTo.trim()).replace(/\n/g, '<br>')}</div>` : ''}
        </div>`
      : '';

  const wmHtml = opts.watermarkSrc
    ? `<div class="wm-img"><img src="${esc(opts.watermarkSrc)}" alt="" /></div>`
    : opts.watermarkText?.trim()
      ? `<div class="wm-txt">${esc(opts.watermarkText.trim())}</div>`
      : '';

  const dirAttr = opts.language === 'Urdu' ? ' dir="rtl"' : '';

  const html = `<!doctype html>
<html${dirAttr}>
<head>
<meta charset="utf-8" />
<title>${esc(opts.title || 'Official Letter')}</title>
<link rel="preconnect" href="https://fonts.googleapis.com" />
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
<link href="${fontSpec.href}" rel="stylesheet" />
<style>
  @page { size: A4 portrait; margin: 0; }
  * { box-sizing: border-box; }
  html, body {
    margin: 0;
    padding: 0;
    background: #fff;
    color: #111;
    font-family: ${fontStack};
    font-size: 12pt;
    line-height: ${opts.lineSpacing || '1.25'};
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }
  .page {
    position: relative;
    width: 210mm;
    min-height: 297mm;
    padding: ${margin.top}mm ${margin.right}mm ${margin.bottom}mm ${margin.left}mm;
    background: #fff;
    border: ${opts.includePageBorder ? '1.5px solid #475569' : 'none'};
  }
  .content { position: relative; z-index: 1; }
  .priority-stamp {
    text-align: right;
    font-size: 9.5pt;
    font-weight: 800;
    letter-spacing: 0.08em;
    color: #9f1239;
    margin-bottom: 6px;
  }
  .letterhead {
    text-align: center;
    padding-bottom: 8px;
    margin-bottom: 12px;
    border-bottom: 2px solid #0A2E2E;
  }
  .logo { max-height: 70px; display: block; margin: 0 auto 6px; }
  .dept { font-size: 13pt; font-weight: 700; text-transform: uppercase; margin: 0 0 2px; }
  .dept-hi { font-size: 13pt; font-weight: 700; margin: 0 0 1px; }
  .meta-row {
    display: flex;
    justify-content: space-between;
    font-weight: 700;
    font-size: 11pt;
    margin-bottom: 12px;
    padding-bottom: 6px;
    border-bottom: 1px solid #d6d3ce;
  }
  .body { text-align: ${opts.bodyTextAlign || 'justify'}; }
  .body p { margin: 0 0 7px 0; orphans: 3; widows: 3; }
  .body ul, .body ol { margin: 6px 0 8px 22px; }
  .body li { margin-bottom: 3px; }
  .body table { width: 100%; border-collapse: collapse; margin: 8px 0; }
  .body td, .body th { border: 1px solid #222; padding: 5px 7px; }
  .body hr { border: 0; border-top: 1px solid #555; margin: 10px 0; }
  .sig { margin-top: 28px; text-align: right; padding-right: 12px; page-break-inside: avoid; }
  .sig-name { font-size: 12pt; font-weight: 700; }
  .sig-desig { font-size: 11pt; font-style: italic; }
  .extras { margin-top: 18px; font-size: 11pt; page-break-inside: avoid; }
  .psg-manual-page-break { display: block; height: 0; border: 0; break-after: page; page-break-after: always; }
  .wm-img { position: fixed; inset: 0; display: flex; align-items: center; justify-content: center; pointer-events: none; z-index: 0; }
  .wm-img img { max-width: 42%; max-height: 42%; opacity: ${wmOp}; object-fit: contain; }
  .wm-txt { position: fixed; inset: 0; display: flex; align-items: center; justify-content: center; font-size: 52px; font-weight: 800; color: rgba(0,0,0,${Math.min(0.22, wmOp * 0.85)}); text-transform: uppercase; transform: rotate(-38deg); pointer-events: none; z-index: 0; }
</style>
</head>
<body>
  ${wmHtml}
  <div class="page">
    <div class="content">
      ${priorityHtml}
      ${headerHtml}
      ${metaHtml}
      <div class="body">${opts.bodyHtml || ''}</div>
      ${sigHtml}
      ${extrasHtml}
    </div>
  </div>
</body>
</html>`;

  const oldFrame = document.getElementById('irmutual-vector-print-frame');
  if (oldFrame) oldFrame.remove();

  const iframe = document.createElement('iframe');
  iframe.id = 'irmutual-vector-print-frame';
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  iframe.style.visibility = 'hidden';
  document.body.appendChild(iframe);

  const doc = iframe.contentDocument || iframe.contentWindow?.document;
  if (!doc || !iframe.contentWindow) {
    iframe.remove();
    window.print();
    return;
  }
  doc.open();
  doc.write(html);
  doc.close();

  const triggerPrint = () => {
    try {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
    } finally {
      setTimeout(() => iframe.remove(), 4000);
    }
  };

  if (doc.fonts && typeof doc.fonts.ready?.then === 'function') {
    Promise.race([doc.fonts.ready, new Promise((r) => setTimeout(r, 900))]).then(() => {
      setTimeout(triggerPrint, 80);
    });
  } else {
    setTimeout(triggerPrint, 350);
  }
}

interface InlineRunSpec {
  text: string;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  strike?: boolean;
}

function parseInlineRuns(
  node: Node,
  inherited: Omit<InlineRunSpec, 'text'> = {}
): InlineRunSpec[] {
  if (node.nodeType === Node.TEXT_NODE) {
    const t = node.textContent || '';
    return t ? [{ text: t, ...inherited }] : [];
  }
  if (node.nodeType !== Node.ELEMENT_NODE) return [];
  const el = node as HTMLElement;
  const tag = el.tagName.toLowerCase();
  if (tag === 'br') return [{ text: '\n', ...inherited }];

  const nextStyle = { ...inherited };
  if (tag === 'b' || tag === 'strong') nextStyle.bold = true;
  if (tag === 'i' || tag === 'em') nextStyle.italic = true;
  if (tag === 'u') nextStyle.underline = true;
  if (tag === 's' || tag === 'strike' || tag === 'del') nextStyle.strike = true;

  const fw = el.style?.fontWeight || '';
  if (fw === 'bold' || Number(fw) >= 600) nextStyle.bold = true;
  if (el.style?.fontStyle === 'italic') nextStyle.italic = true;
  if (/underline/i.test(el.style?.textDecoration || '')) nextStyle.underline = true;
  if (/line-through/i.test(el.style?.textDecoration || '')) nextStyle.strike = true;

  const out: InlineRunSpec[] = [];
  el.childNodes.forEach((child) => {
    out.push(...parseInlineRuns(child, nextStyle));
  });
  return out;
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

  if (typeof document !== 'undefined') {
    const tmp = document.createElement('div');
    tmp.innerHTML = opts.bodyHtml || '';
    const txt = (tmp.innerText || tmp.textContent || '').replace(/\n{3,}/g, '\n\n').trim();
    if (txt) parts.push(txt);
  } else {
    const stripped = String(opts.bodyHtml || '')
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<\/p>/gi, '\n\n')
      .replace(/<[^>]+>/g, '')
      .trim();
    if (stripped) parts.push(stripped);
  }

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
  language?: string;
  logoSrc?: string;
  priority?: string;
  fontFamily?: string;
  fileName?: string;
}) {
  const fileName = opts.fileName || 'official-letter.docx';
  const font = opts.fontFamily || 'Times New Roman';
  const isHindi = opts.language === 'Hindi';

  try {
    const {
      Document,
      Packer,
      Paragraph,
      TextRun,
      ImageRun,
      AlignmentType,
      BorderStyle,
      Table,
      TableRow,
      TableCell,
      WidthType,
    } = await import('docx');
    const children: any[] = [];

    if (opts.priority && opts.priority !== 'Normal') {
      children.push(
        new Paragraph({
          alignment: AlignmentType.RIGHT,
          spacing: { after: 80 },
          children: [
            new TextRun({
              text: opts.priority.toUpperCase(),
              bold: true,
              size: 20,
              color: '9F1239',
              font,
            }),
          ],
        })
      );
    }

    if (opts.logoSrc && /^data:image\/(png|jpeg|jpg);base64,/i.test(opts.logoSrc)) {
      try {
        const mimeMatch = opts.logoSrc.match(/^data:image\/(png|jpeg|jpg);base64,(.+)$/i);
        if (mimeMatch) {
          const imgType = mimeMatch[1].toLowerCase() === 'png' ? 'png' : 'jpg';
          const binStr = atob(mimeMatch[2]);
          const bytes = new Uint8Array(binStr.length);
          for (let i = 0; i < binStr.length; i++) bytes[i] = binStr.charCodeAt(i);
          children.push(
            new Paragraph({
              alignment: AlignmentType.CENTER,
              spacing: { after: 80 },
              children: [
                new ImageRun({
                  type: imgType,
                  data: bytes,
                  transformation: { width: 64, height: 64 },
                }),
              ],
            })
          );
        }
      } catch {
        // Skip invalid image safely
      }
    }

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
      opts.letterNo?.trim() ? `${isHindi ? 'पत्रांक' : 'No'}: ${opts.letterNo.trim()}` : '',
      opts.letterDate?.trim() ? `${isHindi ? 'दिनांक' : 'Date'}: ${opts.letterDate.trim()}` : '',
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

    const alignMap = {
      left: AlignmentType.LEFT,
      center: AlignmentType.CENTER,
      right: AlignmentType.RIGHT,
      justify: AlignmentType.JUSTIFIED,
    };

    const makeTextRuns = (runs: InlineRunSpec[], size = 24) => {
      const out: any[] = [];
      for (const r of runs) {
        const parts = r.text.split('\n');
        parts.forEach((p, idx) => {
          if (idx > 0) out.push(new TextRun({ break: 1, font, size }));
          if (p) {
            out.push(
              new TextRun({
                text: p,
                bold: r.bold,
                italics: r.italic,
                underline: r.underline ? {} : undefined,
                strike: r.strike,
                size,
                font,
              })
            );
          }
        });
      }
      return out.length ? out : [new TextRun({ text: '', size, font })];
    };

    const container = document.createElement('div');
    container.innerHTML = opts.bodyHtml || '';

    container.childNodes.forEach((node) => {
      if (node.nodeType === Node.TEXT_NODE) {
        const t = (node.textContent || '').trim();
        if (t) {
          children.push(
            new Paragraph({
              alignment: AlignmentType.JUSTIFIED,
              spacing: { after: 120, line: 276 },
              children: [new TextRun({ text: t, size: 24, font })],
            })
          );
        }
        return;
      }
      if (node.nodeType !== Node.ELEMENT_NODE) return;
      const el = node as HTMLElement;
      const tag = el.tagName.toLowerCase();

      if (tag === 'ul' || tag === 'ol') {
        el.querySelectorAll('li').forEach((li, idx) => {
          const prefix = tag === 'ol' ? `${idx + 1}. ` : '• ';
          const runs = [{ text: prefix, bold: false }, ...parseInlineRuns(li)];
          children.push(
            new Paragraph({
              alignment: AlignmentType.JUSTIFIED,
              spacing: { after: 80, line: 276 },
              indent: { left: 360 },
              children: makeTextRuns(runs, 24),
            })
          );
        });
        return;
      }

      if (tag === 'table') {
        const trNodes = Array.from(el.querySelectorAll('tr'));
        if (trNodes.length > 0) {
          const rows = trNodes.map((tr) => {
            const cells = Array.from(tr.querySelectorAll('th, td')).map(
              (cell) =>
                new TableCell({
                  children: [
                    new Paragraph({
                      spacing: { after: 40 },
                      children: makeTextRuns(
                        parseInlineRuns(cell, { bold: cell.tagName.toLowerCase() === 'th' }),
                        22
                      ),
                    }),
                  ],
                })
            );
            return new TableRow({ children: cells });
          });
          children.push(
            new Table({
              width: { size: 100, type: WidthType.PERCENTAGE },
              rows,
            })
          );
          children.push(new Paragraph({ children: [new TextRun('')] }));
        }
        return;
      }

      if (tag === 'hr') {
        children.push(
          new Paragraph({
            spacing: { after: 120 },
            border: { bottom: { color: '555555', size: 6, style: BorderStyle.SINGLE, space: 4 } },
            children: [new TextRun('')],
          })
        );
        return;
      }

      const alignStyle = (el.style?.textAlign || '').toLowerCase() as keyof typeof alignMap;
      const align = alignMap[alignStyle] || AlignmentType.JUSTIFIED;
      const firstLineIndent = /px|em|pt/i.test(el.style?.textIndent || '') ? { firstLine: 560 } : undefined;
      const runs = parseInlineRuns(el);
      if (!runs.some((r) => r.text.trim())) return;
      children.push(
        new Paragraph({
          alignment: align,
          indent: firstLineIndent,
          spacing: { after: 130, line: 276 },
          children: makeTextRuns(runs, 24),
        })
      );
    });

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
            new TextRun({ text: `${isHindi ? 'संलग्नक' : 'Encl'}: `, bold: true, size: 22, font }),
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
            new TextRun({ text: `${isHindi ? 'प्रतिलिपि' : 'Copy to'}: `, bold: true, size: 22, font }),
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
