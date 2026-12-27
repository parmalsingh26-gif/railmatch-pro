export interface PosterCardData {
  name: string;
  hrmsId?: string;
  zone: string;
  division: string;
  station?: string;
  department: string;
  post: string;
  gradePay: string;
  category: string;
  wantedZones: string[];
  wantedDivisions?: string[];
  contactMobile?: string;
  listingType?: 'hrms' | 'pool' | 'you';
}

function wrapText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = '';
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = w;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  return lines;
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export async function generateTransferPosterBlob(data: PosterCardData): Promise<Blob> {
  const size = 1080;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable');

  // Background
  ctx.fillStyle = '#FBF8F3';
  ctx.fillRect(0, 0, size, size);

  // Subtle decorative circles
  ctx.fillStyle = 'rgba(13, 107, 94, 0.08)';
  ctx.beginPath();
  ctx.arc(980, 260, 260, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(200, 90, 38, 0.07)';
  ctx.beginPath();
  ctx.arc(100, 900, 220, 0, Math.PI * 2);
  ctx.fill();

  // Top Header Bar
  ctx.fillStyle = '#0A2E2E';
  roundRect(ctx, 48, 48, size - 96, 148, 32);
  ctx.fill();

  // Header Badge Icon
  ctx.fillStyle = '#FBF8F3';
  roundRect(ctx, 84, 82, 80, 80, 20);
  ctx.fill();
  ctx.fillStyle = '#0A2E2E';
  ctx.font = '800 38px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('⇄', 124, 136);

  ctx.textAlign = 'left';
  ctx.fillStyle = '#FBF8F3';
  ctx.font = '800 44px system-ui, -apple-system, sans-serif';
  ctx.fillText('IRMutual', 188, 122);
  ctx.fillStyle = '#7CE3C6';
  ctx.font = '600 22px monospace';
  ctx.fillText('irmutual.in • Indian Railways Mutual Transfer', 188, 156);

  // Right Pill
  ctx.fillStyle = '#C85A26';
  roundRect(ctx, size - 310, 96, 224, 52, 26);
  ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '700 20px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('MUTUAL WANTED', size - 198, 129);

  // Main Card
  ctx.fillStyle = '#FFFFFF';
  ctx.strokeStyle = 'rgba(10, 46, 46, 0.12)';
  ctx.lineWidth = 3;
  roundRect(ctx, 48, 228, size - 96, 668, 36);
  ctx.fill();
  ctx.stroke();

  // Employee Name & Tag
  ctx.textAlign = 'left';
  ctx.fillStyle = '#5C625F';
  ctx.font = '700 20px monospace';
  ctx.fillText(
    data.listingType === 'hrms' || data.listingType === 'you' ? '✓ VERIFIED EMPLOYEE PROFILE' : 'ACTIVE TRANSFER LISTING',
    92,
    290
  );

  ctx.fillStyle = '#0A2E2E';
  ctx.font = '800 46px system-ui, -apple-system, sans-serif';
  ctx.fillText((data.name || 'Railway Employee').slice(0, 28), 92, 346);

  if (data.hrmsId) {
    ctx.fillStyle = '#0D6B5E';
    ctx.font = '700 24px monospace';
    ctx.fillText(`HRMS: ${data.hrmsId}`, 92, 382);
  }

  // Corridor Box (FROM -> TO)
  ctx.fillStyle = '#F3EFE7';
  roundRect(ctx, 84, 412, size - 168, 200, 28);
  ctx.fill();

  // FROM side
  ctx.fillStyle = '#5C625F';
  ctx.font = '700 18px monospace';
  ctx.fillText('CURRENT POSTING (FROM)', 118, 456);
  ctx.fillStyle = '#0A2E2E';
  ctx.font = '800 36px system-ui, -apple-system, sans-serif';
  ctx.fillText((data.division || data.zone || 'India').slice(0, 18), 118, 504);
  ctx.fillStyle = '#0D6B5E';
  ctx.font = '600 22px system-ui, -apple-system, sans-serif';
  const fromSub = [data.station && data.station !== 'Unspecified' ? data.station : '', data.zone]
    .filter(Boolean)
    .join(' • ');
  wrapText(ctx, fromSub || 'Indian Railways', 360).slice(0, 2).forEach((ln, idx) => {
    ctx.fillText(ln, 118, 540 + idx * 28);
  });

  // Arrow Circle
  ctx.fillStyle = '#0D6B5E';
  ctx.beginPath();
  ctx.arc(size / 2, 512, 36, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '800 34px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('→', size / 2, 524);

  // TO side
  ctx.textAlign = 'left';
  ctx.fillStyle = '#C85A26';
  ctx.font = '700 18px monospace';
  ctx.fillText('WANTED LOCATION (TO)', size / 2 + 64, 456);
  const toPrimary =
    (data.wantedDivisions && data.wantedDivisions.length > 0
      ? data.wantedDivisions.join(', ')
      : (data.wantedZones || []).join(', ')) || 'Any Zone';
  ctx.fillStyle = '#0A2E2E';
  ctx.font = '800 34px system-ui, -apple-system, sans-serif';
  wrapText(ctx, toPrimary, 365).slice(0, 2).forEach((ln, idx) => {
    ctx.fillText(ln, size / 2 + 64, 502 + idx * 40);
  });
  ctx.fillStyle = '#5C625F';
  ctx.font = '600 21px system-ui, -apple-system, sans-serif';
  if (data.wantedZones?.length && data.wantedDivisions?.length) {
    ctx.fillText(data.wantedZones.slice(0, 2).join(', '), size / 2 + 64, 582);
  }

  // Detail Pills Grid
  const pills = [
    { label: 'POST / DESIGNATION', val: data.post || 'Unspecified' },
    { label: 'DEPARTMENT', val: data.department || 'Railway' },
    { label: 'GRADE PAY', val: data.gradePay ? `GP ₹${data.gradePay}` : 'As per rule' },
    { label: 'CATEGORY', val: data.category || 'UR' },
  ];

  pills.forEach((p, idx) => {
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    const x = 84 + col * 468;
    const y = 640 + row * 102;
    ctx.fillStyle = '#FBF8F3';
    ctx.strokeStyle = 'rgba(10, 46, 46, 0.1)';
    ctx.lineWidth = 2;
    roundRect(ctx, x, y, 444, 84, 20);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#5C625F';
    ctx.font = '700 15px monospace';
    ctx.fillText(p.label, x + 22, y + 30);
    ctx.fillStyle = '#0A2E2E';
    ctx.font = '700 24px system-ui, -apple-system, sans-serif';
    ctx.fillText(p.val.slice(0, 26), x + 22, y + 63);
  });

  // Contact strip inside card
  if (data.contactMobile && !data.contactMobile.includes('*')) {
    ctx.fillStyle = '#E8F4F0';
    roundRect(ctx, 84, 848, size - 168, 36, 12);
    ctx.fill();
    ctx.fillStyle = '#0A2E2E';
    ctx.textAlign = 'center';
    ctx.font = '700 20px monospace';
    ctx.fillText(`📞 Contact: ${data.contactMobile}`, size / 2, 873);
  }

  // Footer CTA
  ctx.fillStyle = '#0D6B5E';
  roundRect(ctx, 48, 924, size - 96, 108, 28);
  ctx.fill();
  ctx.textAlign = 'center';
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '800 30px system-ui, -apple-system, sans-serif';
  ctx.fillText('Find 2-Way & 3-Way Mutual Transfers Free', size / 2, 972);
  ctx.fillStyle = '#D9F7ED';
  ctx.font = '700 24px monospace';
  ctx.fillText('Visit  https://irmutual.in  •  All 18 Zones', size / 2, 1008);

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('Failed to export PNG poster'));
    }, 'image/png');
  });
}

export async function downloadOrShareTransferPoster(
  data: PosterCardData,
  mode: 'download' | 'share' = 'download'
): Promise<'shared' | 'downloaded'> {
  const blob = await generateTransferPosterBlob(data);
  const fileName = `irmutual_${(data.division || data.zone || 'transfer').toLowerCase().replace(/[^a-z0-9]+/g, '_')}.png`;
  const file = new File([blob], fileName, { type: 'image/png' });

  const shareText = `Mutual Transfer Wanted: ${data.division || data.zone} → ${(data.wantedDivisions?.length ? data.wantedDivisions : data.wantedZones).join('/') || 'Any Zone'} | ${data.post} (GP ₹${data.gradePay}, ${data.category}). Search free on https://irmutual.in`;

  if (mode === 'share' && typeof navigator !== 'undefined' && navigator.share && (navigator as any).canShare?.({ files: [file] })) {
    await navigator.share({
      title: 'IRMutual Transfer Poster',
      text: shareText,
      files: [file],
    });
    return 'shared';
  }

  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 5000);

  if (mode === 'share' && typeof navigator !== 'undefined' && navigator.clipboard) {
    navigator.clipboard.writeText(shareText).catch(() => {});
  }
  return 'downloaded';
}
