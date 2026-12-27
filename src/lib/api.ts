export function getAuthToken(): string | null {
  try {
    return localStorage.getItem('token');
  } catch {
    return null;
  }
}

export function clearSessionStorage(): void {
  try {
    localStorage.removeItem('token');
    localStorage.removeItem('hrmsId');
  } catch {
    // ignore storage errors
  }
}

export interface ApiFetchOptions extends RequestInit {
  timeoutMs?: number;
}

export async function apiFetch<T = any>(
  url: string,
  options: ApiFetchOptions = {}
): Promise<{ ok: boolean; status: number; data: T }> {
  const { timeoutMs = 15_000, signal: externalSignal, ...rest } = options;
  const token = getAuthToken();
  const headers = new Headers(rest.headers || {});
  if (token && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  if (rest.body && !(rest.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  if (externalSignal) {
    if (externalSignal.aborted) controller.abort();
    else externalSignal.addEventListener('abort', () => controller.abort(), { once: true });
  }

  try {
    const res = await fetch(url, { ...rest, headers, signal: controller.signal });
    let data: any = null;
    const contentType = res.headers.get('content-type') || '';
    if (contentType.includes('application/json')) {
      data = await res.json().catch(() => null);
    } else {
      const text = await res.text().catch(() => '');
      data = text ? { message: text } : null;
    }

    return { ok: res.ok, status: res.status, data };
  } catch (err: any) {
    const isTimeout = err?.name === 'AbortError';
    return {
      ok: false,
      status: 0,
      data: {
        message: isTimeout
          ? 'Request timed out. Please check your internet connection and try again.'
          : 'Network unavailable. Please check your connection and try again.',
      } as T,
    };
  } finally {
    clearTimeout(timer);
  }
}

export function buildWhatsAppTransferMessage(
  user: { name?: string; hrmsId?: string; mobile?: string } | null,
  tr: {
    zone?: string;
    division?: string;
    station?: string;
    department?: string;
    post?: string;
    gradePay?: string;
    category?: string;
    wantedZones?: string[];
    wantedDivisions?: string[];
    wantedStations?: string[];
  } | null
): string {
  const name = user?.name || 'Railway Employee';
  const hrms = user?.hrmsId ? ` (${user.hrmsId})` : '';
  const curZone = tr?.zone || 'Not specified';
  const curDiv = tr?.division || '-';
  const curStn = tr?.station || '-';
  const dept = tr?.department || '-';
  const post = tr?.post || '-';
  const gp = tr?.gradePay || '-';
  const cat = tr?.category || 'UR';
  const wantedZones = (tr?.wantedZones || []).join(', ') || 'Any Zone';
  const wantedDivs = (tr?.wantedDivisions || []).filter(Boolean).join(', ');
  const wantedStns = (tr?.wantedStations || []).filter(Boolean).join(', ');

  return [
    `🚂 *MUTUAL TRANSFER REQUIRED*`,
    `━━━━━━━━━━━━━━━━`,
    `👤 *Name:* ${name}${hrms}`,
    `💼 *Post:* ${post} (${dept})`,
    `💰 *Grade Pay:* ₹${gp} | *Category:* ${cat}`,
    `📍 *Current Posting:* ${curZone} — ${curDiv} Div (${curStn})`,
    `🎯 *Wanted Zone(s):* ${wantedZones}`,
    wantedDivs ? `🏢 *Wanted Division(s):* ${wantedDivs}` : '',
    wantedStns ? `🚉 *Wanted Station(s):* ${wantedStns}` : '',
    `━━━━━━━━━━━━━━━━`,
    `📩 *Interested? Reply directly on WhatsApp or search my HRMS ID on IRMutual (irmutual.in)!*`,
  ]
    .filter(Boolean)
    .join('\n');
}

export function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function openPrintableDocument(title: string, htmlBody: string): void {
  const win = window.open('', '_blank', 'noopener,noreferrer');
  if (!win) {
    alert('Please allow pop-ups in your browser to print or save PDF.');
    return;
  }
  win.document.write(`<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(title)}</title>
  <style>
    @page { size: A4; margin: 13mm 14mm; }
    * { box-sizing: border-box; }
    body { font-family: 'Noto Sans Devanagari', Arial, Helvetica, sans-serif; padding: 20px; line-height: 1.5; color: #0f172a; max-width: 800px; margin: 0 auto; font-size: 12.5px; }
    .gov-header { text-align: center; border-bottom: 2px solid #0f172a; padding-bottom: 8px; margin-bottom: 14px; }
    .gov-header h1 { font-size: 15.5px; text-transform: uppercase; margin: 0; letter-spacing: 0.4px; }
    .gov-header .sub { font-size: 11px; color: #334155; margin-top: 3px; font-weight: 600; }
    h1 { text-align: center; font-size: 16px; text-transform: uppercase; margin-bottom: 12px; }
    .to-block { margin: 12px 0; font-size: 12.5px; }
    .subject { font-weight: bold; margin: 10px 0 12px; padding: 6px 10px; background: #f8fafc; border-left: 3px solid #0f172a; }
    .proforma-table { width: 100%; border-collapse: collapse; margin: 12px 0; font-size: 11.5px; }
    .proforma-table th, .proforma-table td { border: 1px solid #334155; padding: 6px 8px; vertical-align: top; text-align: left; }
    .proforma-table th { background: #f1f5f9; font-weight: bold; }
    .photo-row { display: flex; justify-content: space-between; gap: 16px; margin: 12px 0; }
    .photo-box { width: 106px; height: 122px; border: 1px dashed #334155; display: flex; align-items: center; justify-content: center; text-align: center; font-size: 10px; color: #475569; padding: 6px; }
    .box { border: 1px solid #94a3b8; padding: 10px 12px; border-radius: 4px; margin-top: 12px; background: #f8fafc; font-size: 11.5px; }
    .endorsement-box { border: 1px solid #334155; padding: 10px 12px; margin-top: 14px; font-size: 11.5px; page-break-inside: avoid; }
    .sig-grid { margin-top: 28px; display: grid; grid-template-columns: repeat(2, 1fr); gap: 28px; font-size: 12px; page-break-inside: avoid; }
    .sig-grid-3 { margin-top: 28px; display: grid; grid-template-columns: repeat(3, 1fr); gap: 18px; font-size: 11px; page-break-inside: avoid; }
    .sig-cell { border-top: 1px solid #0f172a; padding-top: 5px; margin-top: 32px; text-align: center; }
    .row { margin-bottom: 10px; }
    .label { font-weight: bold; }
    .footer { margin-top: 40px; display: flex; justify-content: space-between; font-size: 12.5px; }
    .no-print { margin: 0 0 14px; padding: 10px; background: #e4f2ed; border: 1px solid #0d6b5e; border-radius: 8px; display: flex; justify-content: space-between; align-items: center; font-size: 12px; }
    .print-btn { background: #0a2e2e; color: #fff; border: 0; padding: 7px 14px; border-radius: 6px; font-weight: bold; cursor: pointer; }
    pre { white-space: pre-wrap; font-family: inherit; font-size: 12.5px; line-height: 1.65; }
    @media print { .no-print { display: none !important; } body { padding: 0; } }
  </style>
</head>
<body>
  <div class="no-print">
    <span><strong>Print / Save as PDF:</strong> Choose &ldquo;Save as PDF&rdquo; as Destination in the print dialog.</span>
    <button class="print-btn" onclick="window.print()">Print / Save PDF</button>
  </div>
  ${htmlBody}
  <script>window.addEventListener('load', () => setTimeout(() => window.print(), 250));</script>
</body>
</html>`);
  win.document.close();
}
