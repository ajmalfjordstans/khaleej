'use client';
import { PRIVACY_URL, TERMS_URL } from '@/lib/order/config';

interface Props {
  termsAccepted: boolean;
  marketingOptIn: boolean;
  /** Highlights the terms box after a failed attempt to place the order without ticking it. */
  showTermsError: boolean;
  /** Set when this customer (by phone number) already accepted on an earlier order — show it as accepted instead of asking again. */
  onFile?: { marketingOptIn: boolean } | null;
  onTermsChange: (accepted: boolean) => void;
  onMarketingChange: (optIn: boolean) => void;
}

function LegalName({ label, href }: { label: string; href: string | null }) {
  if (!href) return <>{label}</>;
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className="underline text-accent">
      {label}
    </a>
  );
}

// Two deliberately separate checkboxes (GDPR): accepting the terms is required to order, marketing
// is optional, unticked by default and never bundled into the terms.
export default function ConsentCheckboxes({ termsAccepted, marketingOptIn, showTermsError, onFile, onTermsChange, onMarketingChange }: Props) {
  const marketingBox = (
    <label className="flex items-start gap-2.5 text-left text-xs text-primary/70 cursor-pointer">
      <input
        type="checkbox"
        checked={marketingOptIn}
        onChange={e => onMarketingChange(e.target.checked)}
        className="mt-0.5 h-4 w-4 shrink-0 accent-accent"
      />
      <span>
        Keep me updated with offers and news from this restaurant by email or phone. We&apos;ll only
        use your details to fulfil this order unless you tick this box.
      </span>
    </label>
  );

  if (onFile) {
    return (
      <div className="space-y-2.5 pt-1">
        <p className="flex items-start gap-2 text-left text-xs text-primary/70">
          <span aria-hidden="true" className="font-bold">✓</span>
          <span>
            You&apos;ve already accepted our <LegalName label="Terms & Conditions" href={TERMS_URL} /> and{' '}
            <LegalName label="Privacy Policy" href={PRIVACY_URL} />
            {onFile.marketingOptIn ? ', and agreed to hear about offers and news.' : '.'}
          </span>
        </p>
        {/* Anyone who hasn't opted in is still offered the optional marketing box. */}
        {!onFile.marketingOptIn && marketingBox}
      </div>
    );
  }

  return (
    <div className="space-y-2.5 pt-1">
      <label className={`flex items-start gap-2.5 text-left text-xs cursor-pointer ${showTermsError ? 'text-red-600' : 'text-primary/70'}`}>
        <input
          type="checkbox"
          checked={termsAccepted}
          onChange={e => onTermsChange(e.target.checked)}
          aria-required="true"
          aria-invalid={showTermsError}
          className="mt-0.5 h-4 w-4 shrink-0 accent-accent"
        />
        <span>
          I have read and agree to the <LegalName label="Terms & Conditions" href={TERMS_URL} />
          {' '}and <LegalName label="Privacy Policy" href={PRIVACY_URL} />. *
        </span>
      </label>

      {marketingBox}
    </div>
  );
}
