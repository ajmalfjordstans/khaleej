'use client';

// Cookie notice and settings for this website. The visitor's choice is kept in their own browser
// (the sc_cookie_choice cookie) and, with `record` set, also sent to ShopCube so the restaurant can
// see it in Admin → Cookie choices. The same file is copied into the Nombox, TyMalabar, Zaza and
// Pastai websites: keep the copies in step. Cardiff Catering Company has its own version
// (context/CookieConsentContext.js).
//
// - categories: the optional things this site uses. With none, the banner is a short notice with
//   an OK button, as there is nothing to accept or refuse.
// - version: change it whenever the cookie policy page changes, and visitors are asked again.
// - record: the ShopCube API address and this restaurant's store slug.
// - googleTag: Google Analytics, only after "analytics" is allowed. Its ID comes from ShopCube, where the
//   restaurant connects it (Admin, Website Analytics), so nothing changes here when it does.
// - measurementId: the same tag when the page already knows its ID (ShopCube's own ordering pages).
// - gtmId: Google Tag Manager instead, for a site that has its own. It loads the tag itself, so there
//   measurementId only says where ordering steps go; without it Google drops them.
// - cookieName, anyVersion: for ShopCube's ordering pages, see components/StoreAnalytics.tsx there.
// - trackEvent: ordering steps, sent only while analytics is allowed (see orderAnalytics.ts).
// - Any element with data-cookie-settings opens the settings.

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import type { CSSProperties, ReactNode } from 'react';

export type CookieCategoryKey = 'analytics' | 'media';

export type CookieCategory = {
  key: CookieCategoryKey;
  title: string;
  description: string;
};

export type CookieTheme = {
  background: string;
  text: string;
  muted: string;
  accent: string;
  accentText: string;
  border: string;
  radius?: string;
};

export type CookieConsentConfig = {
  version: string;
  policyHref: string;
  necessary: string;
  categories: CookieCategory[];
  googleTag?: { api: string; store: string };
  measurementId?: string;
  cookieName?: string;
  /** Accept a choice saved under another policy version, such as the restaurant's own website's. */
  anyVersion?: boolean;
  gtmId?: string;
  record?: { api: string; store?: string };
  theme: CookieTheme;
};

type Choices = Partial<Record<CookieCategoryKey, boolean>>;
// id: a random number for this browser. sent: ShopCube has saved this choice.
type SavedChoice = { version: string; choices: Choices; savedAt: number; id?: string; sent?: boolean };

const COOKIE_NAME = 'sc_cookie_choice';
const cookieName = (config: CookieConsentConfig) => config.cookieName ?? COOKIE_NAME;
const MAX_AGE_SECONDS = 60 * 60 * 24 * 183; // about 6 months
const OPEN_EVENT = 'sc-cookie-settings';

// ---- Shared state, so a map elsewhere on the page can react to the choice ----

let saved: SavedChoice | null = null;
let loaded = false;
let activeConfig: CookieConsentConfig | null = null;
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function setSaved(next: SavedChoice | null) {
  saved = next;
  loaded = true;
  listeners.forEach((l) => l());
}

/** The visitor's current choice, or null before they have chosen. */
export function useCookieChoice(): SavedChoice | null {
  return useSyncExternalStore(subscribe, () => saved, () => null);
}

export function openCookieSettings() {
  window.dispatchEvent(new Event(OPEN_EVENT));
}

function readCookie(config: CookieConsentConfig): SavedChoice | null {
  try {
    const prefix = `${cookieName(config)}=`;
    const entry = document.cookie
      .split(';')
      .map((part) => part.trim())
      .find((part) => part.startsWith(prefix));
    return entry ? (JSON.parse(decodeURIComponent(entry.slice(prefix.length))) as SavedChoice) : null;
  } catch {
    return null;
  }
}

function writeCookie(config: CookieConsentConfig, choice: SavedChoice) {
  try {
    const secure = window.location.protocol === 'https:' ? '; Secure' : '';
    const age = Math.max(0, MAX_AGE_SECONDS - Math.floor((Date.now() - choice.savedAt) / 1000));
    document.cookie = `${cookieName(config)}=${encodeURIComponent(JSON.stringify(choice))}; Path=/; Max-Age=${age}; SameSite=Lax${secure}`;
  } catch {
    /* cookies blocked: the choice still applies to this page view */
  }
}

function newVisitorId(): string {
  if (crypto.randomUUID) return crypto.randomUUID();
  // Older browsers: the same kind of random id, built by hand.
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 15) | 64;
  bytes[8] = (bytes[8] & 63) | 128;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return hex.replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, '$1-$2-$3-$4-$5');
}

/** Best effort: the website works the same if this fails, and it is tried again on the next page load. */
function sendChoice(config: CookieConsentConfig, choice: SavedChoice) {
  if (!config.record || !config.categories.length || !choice.id || choice.sent) return;
  fetch(`${config.record.api.replace(/\/+$/, '')}/cookie-consents`, {
    method: 'POST',
    keepalive: true,
    credentials: 'omit',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      visitorId: choice.id,
      policyVersion: choice.version,
      store: config.record.store,
      offered: config.categories.map((c) => c.key),
      choices: choice.choices,
    }),
  })
    .then((res) => {
      // A refused record (400) would be refused again; anything else is worth another try.
      if (!res.ok && res.status !== 400) return;
      choice.sent = true;
      if (saved === choice) writeCookie(config, choice);
    })
    .catch(() => {
      /* offline or blocked */
    });
}

function readChoice(config: CookieConsentConfig): SavedChoice | null {
  try {
    const parsed = readCookie(config);
    if (!parsed || (parsed.version !== config.version && !config.anyVersion) || typeof parsed.savedAt !== 'number') return null;
    if (Date.now() - parsed.savedAt >= MAX_AGE_SECONDS * 1000) return null;
    const choices: Choices = {};
    for (const c of config.categories) {
      if (typeof parsed.choices?.[c.key] !== 'boolean') return null;
      choices[c.key] = parsed.choices[c.key];
    }
    return { version: parsed.version, choices, savedAt: parsed.savedAt, id: parsed.id, sent: parsed.sent };
  } catch {
    return null;
  }
}

/** Saves a choice for every optional category; any not given counts as refused. */
export function saveCookieChoices(choices: Choices) {
  const config = activeConfig;
  if (!config) return;
  const complete: Choices = {};
  for (const c of config.categories) complete[c.key] = Boolean(choices[c.key]);
  const next: SavedChoice = { version: config.version, choices: complete, savedAt: Date.now() };
  // The same id is kept when someone changes their mind, so the records form a history.
  if (config.record) next.id = saved?.id ?? readCookie(config)?.id ?? newVisitorId();
  writeCookie(config, next);
  setSaved(next);
  sendChoice(config, next);
}

// ---- Google Analytics, only with "analytics" allowed ----

type GtagWindow = Window & { dataLayer?: unknown[]; __scConsentDefault?: boolean };

function gtag(...args: unknown[]) {
  void args;
  const w = window as GtagWindow;
  w.dataLayer = w.dataLayer || [];
  // Google's consent commands must be pushed as an arguments object.
  // eslint-disable-next-line prefer-rest-params
  w.dataLayer.push(arguments);
}

function removeAnalyticsCookies() {
  const host = window.location.hostname;
  const domains = ['', host, `.${host.replace(/^www\./, '')}`];
  for (const part of document.cookie.split(';')) {
    const name = part.split('=')[0].trim();
    if (!/^_ga|^_gid$|^_gat/.test(name)) continue;
    for (const d of domains) {
      document.cookie = `${name}=; Path=/; Max-Age=0${d ? `; Domain=${d}` : ''}`;
    }
  }
}

// Addresses that open someone's order, booking or password reset, or that Stripe sends a payment back
// to. Google would be sent the whole address, so it isn't loaded until the visitor is on another one.
const PRIVATE_ADDRESS = /[?#&](t|token|reviewToken|payment_intent|payment_intent_client_secret|setup_intent|redirect_status|email|phone)=/i;

// Undefined until the saved choice has been read: ordering steps before that wait in `waiting`.
let analyticsAllowed: boolean | undefined;
let loadStarted = false;
let measurementId: string | null = null;
let tagReady = false;
let waiting: [string, Record<string, unknown>][] = [];

/** Sends an ordering step to Google Analytics, or drops it when the visitor hasn't allowed that. */
export function trackEvent(name: string, params: Record<string, unknown>) {
  if (analyticsAllowed === false) return;
  // Waits while the tag loads: after a card payment the order is known before the address is public.
  if (!tagReady) waiting = [...waiting, [name, params] as [string, Record<string, unknown>]].slice(-20);
  else gtag('event', name, measurementId ? { ...params, send_to: measurementId } : params);
}

function setTagReady() {
  tagReady = true;
  const events = waiting;
  waiting = [];
  events.forEach(([name, params]) => trackEvent(name, params));
}

/** Leaving this website's pages without a page load, such as to another store on ShopCube. */
function stopAnalytics() {
  if (measurementId) (window as unknown as Record<string, unknown>)[`ga-disable-${measurementId}`] = true;
  analyticsAllowed = undefined;
  loadStarted = false;
  measurementId = null;
  tagReady = false;
  waiting = [];
}

function onPublicAddress(run: () => void) {
  if (!PRIVATE_ADDRESS.test(window.location.search + window.location.hash)) run();
  else setTimeout(() => onPublicAddress(run), 500);
}

function addScript(src: string) {
  const s = document.createElement('script');
  s.async = true;
  s.src = src;
  document.head.appendChild(s);
}

async function loadAnalytics({ gtmId, googleTag, measurementId: knownId }: CookieConsentConfig) {
  if (gtmId) {
    const w = window as GtagWindow;
    onPublicAddress(() => {
      if (!analyticsAllowed) { loadStarted = false; return; }
      if (knownId) {
        measurementId = knownId;
        (window as unknown as Record<string, unknown>)[`ga-disable-${knownId}`] = false;
      }
      w.dataLayer?.push({ 'gtm.start': Date.now(), event: 'gtm.js' });
      addScript(`https://www.googletagmanager.com/gtm.js?id=${encodeURIComponent(gtmId)}`);
      setTagReady();
    });
    return;
  }
  try {
    let id: string | undefined = knownId;
    if (googleTag) {
      const res = await fetch(`${googleTag.api.replace(/\/+$/, '')}/store/analytics/tag/${googleTag.store}`);
      id = (await res.json())?.data?.measurementId;
    }
    if (!id || !/^G-[A-Z0-9]+$/.test(id)) return; // not connected in ShopCube
    const tag = id;
    onPublicAddress(() => {
      if (!analyticsAllowed) { loadStarted = false; return; }
      measurementId = tag;
      (window as unknown as Record<string, unknown>)[`ga-disable-${tag}`] = false;
      gtag('js', new Date());
      const from = document.referrer;
      gtag('config', tag, {
        // The page before may have had a private address too.
        ...(PRIVATE_ADDRESS.test(from) && { page_referrer: from.split(/[?#]/)[0] }),
        // Back from paying: Stripe is not where the visitor came from.
        ...(/^https:\/\/([^/]+\.)?stripe\.com(\/|$)/.test(from) && { ignore_referrer: 'true' }),
      });
      addScript(`https://www.googletagmanager.com/gtag/js?id=${tag}`);
      setTagReady();
    });
  } catch {
    loadStarted = false; /* offline or blocked: the website works the same without it */
  }
}

function applyAnalytics(config: CookieConsentConfig, allowed: boolean) {
  if (!config.gtmId && !config.googleTag && !config.measurementId) return;
  analyticsAllowed = allowed;
  const w = window as GtagWindow;
  if (!w.__scConsentDefault) {
    gtag('consent', 'default', {
      ad_storage: 'denied',
      ad_user_data: 'denied',
      ad_personalization: 'denied',
      analytics_storage: 'denied',
    });
    w.__scConsentDefault = true;
  }
  gtag('consent', 'update', { analytics_storage: allowed ? 'granted' : 'denied' });
  // Google's own switch: without it, a tag that is already running still sends visits without cookies.
  if (measurementId) (window as unknown as Record<string, unknown>)[`ga-disable-${measurementId}`] = !allowed;
  if (allowed && !loadStarted) {
    loadStarted = true;
    void loadAnalytics(config);
  }
  if (!allowed) {
    waiting = [];
    removeAnalyticsCookies();
  }
}

// ---- The banner and settings ----

export function CookieConsent({ config }: { config: CookieConsentConfig }) {
  const choice = useCookieChoice();
  // True once the saved choice has been read in the browser (never during server rendering).
  const mounted = useSyncExternalStore(subscribe, () => loaded, () => false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [draft, setDraft] = useState<Choices>({});
  const firstButton = useRef<HTMLButtonElement>(null);
  const hasOptional = config.categories.length > 0;

  useEffect(() => {
    activeConfig = config;
    setSaved(readChoice(config));
    if (saved) sendChoice(config, saved);
  }, [config]);

  useEffect(() => {
    // Not `choice`: on the first run that can still be the previous store's, before this one's is read.
    if (loaded && activeConfig === config) applyAnalytics(config, Boolean(saved?.choices.analytics));
  }, [mounted, choice, config]);

  useEffect(() => stopAnalytics, []);

  const openSettings = useCallback(() => {
    setDraft({ ...(saved?.choices ?? {}) });
    setSettingsOpen(true);
  }, []);

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      const target = e.target instanceof Element ? e.target.closest('[data-cookie-settings]') : null;
      if (!target) return;
      e.preventDefault();
      openSettings();
    };
    document.addEventListener('click', onClick);
    window.addEventListener(OPEN_EVENT, openSettings);
    return () => {
      document.removeEventListener('click', onClick);
      window.removeEventListener(OPEN_EVENT, openSettings);
    };
  }, [openSettings]);

  useEffect(() => {
    if (!settingsOpen) return;
    const before = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    firstButton.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSettingsOpen(false);
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      before?.focus?.();
    };
  }, [settingsOpen]);

  if (!mounted) return null;

  const all = (value: boolean) => {
    const next: Choices = {};
    for (const c of config.categories) next[c.key] = value;
    saveCookieChoices(next);
    setSettingsOpen(false);
  };

  const t = config.theme;
  const vars = {
    '--scc-bg': t.background,
    '--scc-text': t.text,
    '--scc-muted': t.muted,
    '--scc-accent': t.accent,
    '--scc-accent-text': t.accentText,
    '--scc-border': t.border,
    '--scc-radius': t.radius ?? '12px',
  } as CSSProperties;

  const policyLink = (
    <a className="scc-link" href={config.policyHref}>
      Cookie policy
    </a>
  );
  const showNotice = !choice && !settingsOpen;
  const showSettings = settingsOpen && hasOptional;

  return (
    <div style={vars}>
      <style>{STYLES}</style>
      {(showNotice || (settingsOpen && !hasOptional)) && (
        <aside className="scc-banner" role="region" aria-label="Cookie notice">
          <p className="scc-title">Cookies on this website</p>
          {hasOptional ? (
            <p className="scc-text">
              We use necessary storage to make this website work. With your permission we also use{' '}
              {config.categories.map((c) => c.title.toLowerCase()).join(' and ')}. {policyLink}
            </p>
          ) : (
            <p className="scc-text">
              This website only uses the storage it needs to work. Nothing is used for analytics or
              advertising. {policyLink}
            </p>
          )}
          <div className="scc-actions">
            {hasOptional ? (
              <>
                <button type="button" className="scc-btn" onClick={() => all(false)}>
                  Reject all
                </button>
                <button type="button" className="scc-btn" onClick={() => all(true)}>
                  Accept all
                </button>
                <button type="button" className="scc-btn scc-btn-outline" onClick={openSettings}>
                  Manage choices
                </button>
              </>
            ) : (
              <button
                type="button"
                className="scc-btn"
                onClick={() => {
                  saveCookieChoices({});
                  setSettingsOpen(false);
                }}
              >
                OK
              </button>
            )}
          </div>
        </aside>
      )}

      {showSettings && (
        <div className="scc-backdrop" onClick={() => setSettingsOpen(false)}>
          <div
            className="scc-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="scc-modal-title"
            onClick={(e) => e.stopPropagation()}
          >
            <p id="scc-modal-title" className="scc-title">
              Cookie settings
            </p>
            <p className="scc-text">
              Choose what this website may use. You can change this at any time. {policyLink}
            </p>
            <div className="scc-options">
              <div className="scc-option">
                <div>
                  <p className="scc-option-title">Necessary</p>
                  <p className="scc-text">{config.necessary}</p>
                </div>
                <span className="scc-always">Always on</span>
              </div>
              {config.categories.map((c) => (
                <label key={c.key} className="scc-option scc-option-toggle">
                  <div>
                    <p className="scc-option-title">{c.title}</p>
                    <p className="scc-text">{c.description}</p>
                  </div>
                  <span className="scc-switch">
                    <input
                      type="checkbox"
                      checked={Boolean(draft[c.key])}
                      onChange={(e) => setDraft((d) => ({ ...d, [c.key]: e.target.checked }))}
                    />
                    <span aria-hidden="true" />
                  </span>
                </label>
              ))}
            </div>
            <div className="scc-actions">
              <button ref={firstButton} type="button" className="scc-btn" onClick={() => all(false)}>
                Reject all
              </button>
              <button type="button" className="scc-btn" onClick={() => all(true)}>
                Accept all
              </button>
              <button
                type="button"
                className="scc-btn scc-btn-outline"
                onClick={() => {
                  saveCookieChoices(draft);
                  setSettingsOpen(false);
                }}
              >
                Save choices
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/** A map or video that loads only after "maps and videos" is allowed. */
export function ConsentEmbed({
  src,
  title,
  provider,
  className,
  fallback,
}: {
  src: string;
  title: string;
  provider: string;
  className?: string;
  fallback?: ReactNode;
}) {
  const choice = useCookieChoice();
  if (choice?.choices.media) {
    return (
      <iframe
        className={className}
        src={src}
        title={title}
        loading="lazy"
        referrerPolicy="no-referrer-when-downgrade"
        allowFullScreen
        style={{ border: 0, width: '100%', height: '100%', display: 'block' }}
      />
    );
  }
  return (
    <div className={`scc-embed ${className ?? ''}`}>
      <p>This comes from {provider}, which may set cookies.</p>
      <div className="scc-embed-actions">
        <button
          type="button"
          onClick={() => saveCookieChoices({ ...(choice?.choices ?? {}), media: true })}
        >
          Allow and show
        </button>
        {fallback}
      </div>
    </div>
  );
}

const STYLES = `
.scc-banner{position:fixed;z-index:2147483000;left:50%;bottom:16px;transform:translateX(-50%);
  width:min(640px,calc(100% - 24px));box-sizing:border-box;padding:20px 22px;
  background:var(--scc-bg);color:var(--scc-text);border:1px solid var(--scc-border);
  border-radius:var(--scc-radius);box-shadow:0 12px 40px rgba(0,0,0,.25);font-size:15px;line-height:1.5;text-align:left}
.scc-title{margin:0 0 6px;font-weight:700;font-size:17px;color:var(--scc-text)}
.scc-text{margin:0;color:var(--scc-muted);font-size:14px;line-height:1.5}
.scc-link{color:var(--scc-text);text-decoration:underline;text-underline-offset:3px}
.scc-actions{display:flex;flex-wrap:wrap;gap:10px;margin-top:16px}
.scc-btn{flex:1 1 140px;min-height:44px;padding:10px 16px;border-radius:calc(var(--scc-radius) * .6);
  border:1px solid var(--scc-accent);background:var(--scc-accent);color:var(--scc-accent-text);
  font:inherit;font-size:15px;font-weight:600;cursor:pointer}
.scc-btn-outline{background:transparent;color:var(--scc-text)}
.scc-btn:focus-visible,.scc-switch input:focus-visible+span{outline:2px solid var(--scc-accent);outline-offset:2px}
.scc-backdrop{position:fixed;inset:0;z-index:2147483001;display:grid;place-items:center;padding:16px;background:rgba(0,0,0,.55)}
.scc-modal{width:min(560px,100%);max-height:calc(100vh - 32px);overflow-y:auto;box-sizing:border-box;padding:24px;
  background:var(--scc-bg);color:var(--scc-text);border:1px solid var(--scc-border);border-radius:var(--scc-radius);text-align:left}
.scc-options{margin-top:16px;border-top:1px solid var(--scc-border)}
.scc-option{display:flex;justify-content:space-between;align-items:flex-start;gap:16px;padding:14px 0;border-bottom:1px solid var(--scc-border)}
.scc-option-toggle{cursor:pointer}
.scc-option-title{margin:0 0 4px;font-weight:600;color:var(--scc-text)}
.scc-always{flex-shrink:0;font-size:12px;font-weight:600;color:var(--scc-muted);white-space:nowrap}
.scc-switch{position:relative;flex-shrink:0;width:44px;height:26px}
.scc-switch input{position:absolute;inset:0;margin:0;opacity:0;cursor:pointer;z-index:1}
.scc-switch span{position:absolute;inset:0;border-radius:999px;background:var(--scc-border);transition:background .15s}
.scc-switch span::after{content:'';position:absolute;top:3px;left:3px;width:20px;height:20px;border-radius:50%;background:#fff;
  box-shadow:0 1px 3px rgba(0,0,0,.3);transition:transform .15s}
.scc-switch input:checked+span{background:var(--scc-accent)}
.scc-switch input:checked+span::after{transform:translateX(18px)}
.scc-embed{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;width:100%;height:100%;
  min-height:180px;box-sizing:border-box;padding:16px;text-align:center;background:#f3f4f6;color:#1f2937;font-size:14px}
.scc-embed p{margin:0}
.scc-embed-actions{display:flex;flex-wrap:wrap;gap:12px;align-items:center;justify-content:center}
.scc-embed button{min-height:40px;padding:8px 16px;border:1px solid #1f2937;border-radius:8px;background:#fff;color:#1f2937;font:inherit;font-weight:600;cursor:pointer}
.scc-embed a{color:inherit;text-decoration:underline}
@media (prefers-reduced-motion:reduce){.scc-switch span,.scc-switch span::after{transition:none}}
`;
