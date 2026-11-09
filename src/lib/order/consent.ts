/**
 * Remembers, in this browser, which phone numbers have already accepted the Terms & Conditions
 * (and whether they opted in to marketing) on a placed order — so checkout only asks on a
 * customer's first order and afterwards just shows the consent as accepted.
 *
 * Keyed by phone number, not browser-wide, so someone else ordering from a shared device is still
 * asked. This is a convenience, not the record of consent: the server stores the marketing opt-in
 * (Customer.marketingOptIn). A new browser/device, or cleared site data, simply asks again.
 */
const KEY = 'sc_consent_v1';

export interface ConsentOnFile {
  marketingOptIn: boolean;
}

type ConsentStore = Record<string, { acceptedAt: string; marketingOptIn: boolean }>;

function readAll(): ConsentStore {
  try {
    const parsed = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

/** The consent previously given for this phone number on this browser, or null on a first order. */
export function getConsentOnFile(phone: string): ConsentOnFile | null {
  if (typeof window === 'undefined') return null;
  const key = phone.trim();
  if (!key) return null;
  const entry = readAll()[key];
  return entry ? { marketingOptIn: entry.marketingOptIn === true } : null;
}

/** Call once an order is actually placed. An earlier opt-in is never downgraded by a later order. */
export function rememberConsent(phone: string, marketingOptIn: boolean): void {
  const key = phone.trim();
  if (!key) return;
  try {
    const all = readAll();
    const previous = all[key];
    all[key] = {
      acceptedAt: previous?.acceptedAt ?? new Date().toISOString(),
      marketingOptIn: previous?.marketingOptIn === true || marketingOptIn,
    };
    localStorage.setItem(KEY, JSON.stringify(all));
  } catch { /* best-effort — worst case the customer is asked again next time */ }
}
