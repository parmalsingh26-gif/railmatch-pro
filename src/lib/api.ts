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

export async function apiFetch<T = any>(
  url: string,
  options: RequestInit = {}
): Promise<{ ok: boolean; status: number; data: T }> {
  const token = getAuthToken();
  const headers = new Headers(options.headers || {});
  if (token && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  if (options.body && !(options.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(url, { ...options, headers });
  let data: any = null;
  const contentType = res.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    data = await res.json().catch(() => null);
  } else {
    const text = await res.text().catch(() => '');
    data = text ? { message: text } : null;
  }

  return { ok: res.ok, status: res.status, data };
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
<html>
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(title)}</title>
  <style>
    body { font-family: Arial, sans-serif; padding: 36px; line-height: 1.65; color: #0f172a; max-width: 780px; margin: 0 auto; }
    h1 { text-align: center; font-size: 20px; text-transform: uppercase; border-bottom: 2px solid #0f172a; padding-bottom: 10px; margin-bottom: 24px; }
    .row { margin-bottom: 12px; font-size: 14px; }
    .label { font-weight: bold; }
    .box { border: 1px solid #cbd5e1; padding: 14px; border-radius: 6px; margin-top: 18px; background: #f8fafc; font-size: 13px; }
    .footer { margin-top: 56px; display: flex; justify-content: space-between; font-size: 14px; }
    pre { white-space: pre-wrap; font-family: Arial, sans-serif; font-size: 14px; line-height: 1.75; }
    @media print { button { display: none; } body { padding: 16px; } }
  </style>
</head>
<body>
  ${htmlBody}
  <script>window.addEventListener('load', () => window.print());</script>
</body>
</html>`);
  win.document.close();
}
