'use client';

// Cookie notice and settings for this website. The visitor's choice is kept in their own browser
// (the sc_cookie_choice cookie) and, with `record` set, also sent to ShopCube so the restaurant can
// see it in Admin → Cookie choices. The Nombox, TyMalabar, Zaza and Pastai websites have an older
// copy without `record`: they offer no choice, so there is nothing to record. Copy this file there if
// they ever get an optional category. Cardiff Catering Company has its own version
// (context/CookieConsentContext.js).
//
// - categories: the optional things this site uses. With none, the banner is a short notice with
//   an OK button, as there is nothing to accept or refuse.
// - version: change it whenever the cookie policy page changes, and visitors are asked again.
// - record: the ShopCube API address and this restaurant's store slug.
// - gtmId: Google Tag Manager loads only after "analytics" is allowed.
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
  gtmId?: string;
  record?: { api: string; store?: string };
  theme: CookieTheme;
};

type Choices = Partial<Record<CookieCategoryKey, boolean>>;
// id: a random number for this browser. sent: ShopCube has saved this choice.
type SavedChoice = { version: string; choices: Choices; savedAt: number; id?: string; sent?: boolean };

const COOKIE_NAME = 'sc_cookie_choice';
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

function readCookie(): SavedChoice | null {
  try {
    const prefix = `${COOKIE_NAME}=`;
    const entry = document.cookie
      .split(';')
      .map((part) => part.trim())
      .find((part) => part.startsWith(prefix));
    return entry ? (JSON.parse(decodeURIComponent(entry.slice(prefix.length))) as SavedChoice) : null;
  } catch {
    return null;
  }
}

function writeCookie(choice: SavedChoice) {
  try {
    const secure = window.location.protocol === 'https:' ? '; Secure' : '';
    const age = Math.max(0, MAX_AGE_SECONDS - Math.floor((Date.now() - choice.savedAt) / 1000));
    document.cookie = `${COOKIE_NAME}=${encodeURIComponent(JSON.stringify(choice))}; Path=/; Max-Age=${age}; SameSite=Lax${secure}`;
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
      if (saved === choice) writeCookie(choice);
    })
    .catch(() => {
      /* offline or blocked */
    });
}

function readChoice(config: CookieConsentConfig): SavedChoice | null {
  try {
    const parsed = readCookie();
    if (!parsed || parsed.version !== config.version || typeof parsed.savedAt !== 'number') return null;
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
  if (config.record) next.id = saved?.id ?? readCookie()?.id ?? newVisitorId();
  writeCookie(next);
  setSaved(next);
  sendChoice(config, next);
}

// ---- Google Tag Manager, only with "analytics" allowed ----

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

function applyAnalytics(gtmId: string | undefined, allowed: boolean) {
  if (!gtmId) return;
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
  if (allowed && !document.getElementById('sc-gtm')) {
    w.dataLayer = w.dataLayer || [];
    w.dataLayer.push({ 'gtm.start': Date.now(), event: 'gtm.js' });
    const s = document.createElement('script');
    s.id = 'sc-gtm';
    s.async = true;
    s.src = `https://www.googletagmanager.com/gtm.js?id=${encodeURIComponent(gtmId)}`;
    document.head.appendChild(s);
  }
  if (!allowed) removeAnalyticsCookies();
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
    if (mounted) applyAnalytics(config.gtmId, Boolean(choice?.choices.analytics));
  }, [mounted, choice, config.gtmId]);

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
