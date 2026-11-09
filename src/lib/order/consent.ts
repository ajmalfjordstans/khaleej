import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { getConsentStatusApi } from './api';

/**
 * Decides whether checkout still needs to ask for the Terms & Conditions / marketing consent.
 *
 * Source of truth is the server (Customer.termsAcceptedAt / marketingOptIn, looked up by phone
 * number), so it works from any device and honours a withdrawal recorded by staff. This browser's
 * own memory of a placed order is only a fallback for when that lookup can't answer (offline, an
 * older server): it keeps first-order-only behaviour working, nothing more.
 */
const KEY = 'sc_consent_v1';

export interface ConsentOnFile {
  /** Already opted in to marketing. When false the (optional) marketing box is still offered. */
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

/** What this browser remembers for this phone number, or null on a first order. */
function getLocalConsent(phone: string): ConsentOnFile | null {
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

function useDebounced<T>(value: T, ms: number): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return debounced;
}

/**
 * The consent already on file for this phone number, or null on a customer's first order (ask for
 * everything). `enabled` should be false until the cart has hydrated.
 */
export function useConsentOnFile(storeId: string | undefined, phone: string, enabled: boolean): ConsentOnFile | null {
  const trimmed = phone.trim();
  const debounced = useDebounced(trimmed, 500);
  const looksLikePhone = /^\+\d{8,15}$/.test(debounced);

  const { data, isError } = useQuery({
    queryKey: ['consent-status', storeId, debounced],
    queryFn: () => getConsentStatusApi(storeId as string, debounced),
    enabled: enabled && !!storeId && looksLikePhone,
    staleTime: 30_000,
    retry: false,
  });

  if (!enabled) return null;
  const local = getLocalConsent(trimmed);

  // The server has answered for exactly this number: it wins — in particular for marketing, so a
  // withdrawal recorded by staff is never undone by an older opt-in remembered in this browser.
  if (data && debounced === trimmed) {
    return data.termsAccepted || local ? { marketingOptIn: data.marketingOptIn } : null;
  }
  // Still waiting for the server (or the number is still being typed): trust only the terms from
  // this browser's memory and treat marketing as not yet given, so nothing can be re-opted-in by a stale value.
  if (looksLikePhone && !isError) {
    return local ? { marketingOptIn: false } : null;
  }
  // No usable server answer (offline, error, or not a full number yet): fall back to this browser.
  return local;
}
