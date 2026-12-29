import { toast } from 'sonner';

export interface WhatsAppTargetInfo {
  name?: string;
  division?: string;
  zone?: string;
  post?: string;
  gradePay?: string;
  contactMobile?: string;
  wantedDivisions?: string[];
  wantedZones?: string[];
}

export interface WhatsAppViewerInfo {
  name?: string;
  division?: string;
  zone?: string;
  post?: string;
  gradePay?: string;
}

/**
 * Normalizes an Indian mobile number to 10 digits if valid & unmasked.
 */
export function cleanIndianMobile(raw?: string): string | null {
  if (!raw || raw.includes('*')) return null;
  const digits = String(raw).replace(/\D/g, '');
  const ten = digits.length > 10 ? digits.slice(-10) : digits;
  return /^[6-9]\d{9}$/.test(ten) ? ten : null;
}

/**
 * Builds a polite, concise WhatsApp deep link (`https://wa.me/91...`) prefilled
 * with Indian Railways mutual transfer details referencing irmutual.in.
 */
export function buildWhatsAppTransferUrl(
  target: WhatsAppTargetInfo,
  viewer?: WhatsAppViewerInfo | null
): string | null {
  const mobile = cleanIndianMobile(target.contactMobile);
  if (!mobile) return null;

  const targetName = target.name?.trim() || 'Sir/Madam';
  const targetFrom =
    target.division && target.division !== 'Unspecified'
      ? `${target.division}${target.zone ? ` (${target.zone.replace(/\s*Railway$/i, '')})` : ''}`
      : target.zone || 'your division';
  const targetTo =
    target.wantedDivisions && target.wantedDivisions.length > 0
      ? target.wantedDivisions.slice(0, 2).join('/')
      : target.wantedZones && target.wantedZones.length > 0
        ? target.wantedZones[0].replace(/\s*Railway$/i, '')
        : '';

  const postPart =
    target.post && target.post !== 'Unspecified'
      ? `${target.post}${target.gradePay ? ` (GP ${target.gradePay})` : ''}`
      : target.gradePay
        ? `GP ${target.gradePay}`
        : 'Mutual Transfer';

  const lines: string[] = [
    `Namaste ${targetName},`,
    `I saw your ${postPart} mutual transfer listing on IRMutual (irmutual.in): ${targetFrom}${targetTo ? ` → ${targetTo}` : ''}.`,
  ];

  if (viewer?.division || viewer?.zone) {
    const myFrom =
      viewer.division && viewer.division !== 'Unspecified'
        ? viewer.division
        : viewer.zone || '';
    const myPost =
      viewer.post && viewer.post !== 'Unspecified'
        ? `${viewer.post}${viewer.gradePay ? ` GP ${viewer.gradePay}` : ''}`
        : '';
    lines.push(
      `I am currently posted at ${myFrom}${myPost ? ` (${myPost})` : ''}. Are you still looking for a mutual transfer?`
    );
  } else {
    lines.push('Is this mutual transfer option still open? Please reply so we can discuss further.');
  }

  return `https://wa.me/91${mobile}?text=${encodeURIComponent(lines.join(' '))}`;
}

export async function copyTextWithToast(text: string, label = 'Mobile number'): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    toast.success(`${label} copied!`);
    return true;
  } catch {
    toast.error(`Could not copy ${label.toLowerCase()}.`);
    return false;
  }
}
