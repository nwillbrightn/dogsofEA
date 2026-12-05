import {
  ArrowLeft,
  CheckCircle2,
  Cookie,
  FileText,
  Info,
  Scale,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import { useState } from "react";
import { useAuth } from "../context/AuthContext";
import { useCookieConsent } from "../context/CookieConsentContext";

export type LegalDocKey = "about" | "privacy" | "terms" | "cookies" | "safety";

interface LegalPageViewProps {
  activeDoc: LegalDocKey;
  onSelectDoc: (doc: LegalDocKey) => void;
  onBack: () => void;
}

const LEGAL_TABS: ReadonlyArray<{
  key: LegalDocKey;
  label: string;
  icon: typeof ShieldCheck;
}> = [
  { key: "about", label: "About", icon: Info },
  { key: "privacy", label: "Privacy Policy", icon: ShieldCheck },
  { key: "terms", label: "Terms of Service", icon: FileText },
  { key: "cookies", label: "Cookie Policy", icon: Cookie },
  { key: "safety", label: "Safety & Disclaimer", icon: ShieldAlert },
];

export function LegalPageView({
  activeDoc,
  onSelectDoc,
  onBack,
}: LegalPageViewProps) {
  const { user, isAuthenticated, isBusy, acceptTerms } = useAuth();
  const { openPreferencesModal } = useCookieConsent();
  const [checkedTerms, setCheckedTerms] = useState(false);

  const handleAcceptOnPage = async () => {
    if (!checkedTerms) return;
    await acceptTerms({ accepted: true });
  };

  return (
    <div className="container">
      <div className="owner-page-top">
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          onClick={onBack}
        >
          <ArrowLeft size={15} />
          <span>Back to Showcase</span>
        </button>
      </div>

      <nav className="hub-tabs" aria-label="About and policy pages">
        {LEGAL_TABS.map((tab) => {
          const Icon = tab.icon;
          return (
            <button
              key={tab.key}
              type="button"
              className={`hub-tab ${activeDoc === tab.key ? "is-active" : ""}`}
              onClick={() => onSelectDoc(tab.key)}
            >
              <Icon size={15} />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </nav>

      <article className="card panel-card legal-article">
        {activeDoc === "about" && (
          <>
            <header className="legal-header">
              <span className="pill-tag">Silicaport Technologies</span>
              <h1>About DogsOfEA</h1>
              <p className="legal-lead">
                <strong>DogsOfEA</strong> (Dogs of East Africa) is designed,
                developed, and operated by{" "}
                <strong>Silicaport Technologies</strong>.
              </p>
            </header>

            <section className="legal-section">
              <h2>Our Mission</h2>
              <p>
                Built for dog owners, enthusiasts, and kennels across Kenya,
                Uganda, Tanzania, Rwanda, and Burundi, DogsOfEA gives the East
                African canine community a clean, dedicated showcase to share
                their dogs, keep transparent vaccination and profile records,
                and connect responsibly.
              </p>
            </section>

            <section className="legal-section">
              <h2>Developed by Silicaport Technologies</h2>
              <p>
                DogsOfEA is a product of{" "}
                <strong>Silicaport Technologies</strong>, engineered for fast
                performance across both mobile and desktop networks in East
                Africa — preserving original photo quality while adapting
                smoothly to slower connections.
              </p>
            </section>

            <section className="legal-section">
              <h2>Contact Silicaport Technologies</h2>
              <p>
                For platform inquiries, partnerships, or support, reach out to{" "}
                <strong>Silicaport Technologies</strong> via{" "}
                <a
                  href="https://silicaport.com"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  silicaport.com
                </a>{" "}
                or email <strong>support@silicaport.com</strong>.
              </p>
            </section>
          </>
        )}

        {activeDoc === "privacy" && (
          <>
            <header className="legal-header">
              <span className="pill-tag">Effective December 2026</span>
              <h1>Privacy Policy</h1>
              <p className="legal-lead">
                DogsOfEA is developed and operated by{" "}
                <strong>Silicaport Technologies</strong>. We respect your
                privacy and handle personal information responsibly across
                Kenya, Uganda, Tanzania, Rwanda, and Burundi.
              </p>
            </header>

            <section className="legal-section">
              <h2>1. Who Operates This Platform</h2>
              <p>
                This platform (<code>dogsofeastafrica.silicaport.com</code>) is
                developed and maintained by{" "}
                <strong>Silicaport Technologies</strong>, which acts as the data
                operator for information submitted through DogsOfEA.
              </p>
            </section>

            <section className="legal-section">
              <h2>2. Information We Collect</h2>
              <ul>
                <li>
                  <strong>Google Account Details:</strong> Your name, email
                  address, and profile photo provided when you sign in with
                  Google.
                </li>
                <li>
                  <strong>Profile &amp; Kennel Information:</strong> Your chosen
                  account type (Individual or Kennel), kennel name, city, bio,
                  and optional public contacts (phone number, contact email, and
                  Instagram link).
                </li>
                <li>
                  <strong>Dog Showcase Content:</strong> Dog details (name,
                  birth month &amp; year, description, vaccinations, traits, For
                  Sale details) and photos you upload.
                </li>
                <li>
                  <strong>Security Records:</strong> Sign-in timestamps,
                  essential session cookies, and Terms of Service acceptance
                  dates to protect your account.
                </li>
              </ul>
            </section>

            <section className="legal-section">
              <h2>3. How We Use Your Data</h2>
              <p>
                Silicaport Technologies uses your information solely to operate
                DogsOfEA: signing you in securely, displaying your dogs and
                optional public contacts in the showcase, delivering fast
                lighter photos on slower mobile networks, and preventing spam or
                abuse. We never sell your personal data.
              </p>
            </section>

            <section className="legal-section">
              <h2>4. What Is Public vs. Private</h2>
              <p>
                Your Google sign-in email is kept <strong>private</strong>. Only
                your display name, username, kennel name (if applicable), city,
                bio, dogs, and any public contacts you explicitly add (phone,
                contact email, Instagram) appear on your showcase page and dog
                listings.
              </p>
            </section>

            <section className="legal-section">
              <h2>5. Your Rights &amp; Data Deletion</h2>
              <p>
                In line with East African data protection principles, you may
                edit your profile, remove individual dogs or photos, revoke
                optional cookies, or permanently delete your entire account and
                all uploaded photos at any time from{" "}
                <strong>Profile, Contacts &amp; Security</strong>.
              </p>
            </section>

            <section className="legal-section">
              <h2>6. Privacy Contact</h2>
              <p>
                For privacy or data requests, contact{" "}
                <strong>Silicaport Technologies</strong> at{" "}
                <strong>privacy@silicaport.com</strong>.
              </p>
            </section>
          </>
        )}

        {activeDoc === "terms" && (
          <>
            <header className="legal-header">
              <span className="pill-tag">Version 2026-12</span>
              <h1>Terms of Service</h1>
              <p className="legal-lead">
                These Terms of Service govern your use of DogsOfEA, a platform
                developed and operated by{" "}
                <strong>Silicaport Technologies</strong>.
              </p>
            </header>

            <section className="legal-section">
              <h2>1. Eligibility &amp; Honest Accounts</h2>
              <p>
                You must provide accurate information about whether you are an{" "}
                <strong>Individual</strong> owner or a registered/operating{" "}
                <strong>Kennel</strong>. You must be at least 18 years old to
                list a dog For Sale.
              </p>
            </section>

            <section className="legal-section">
              <h2>2. Your Photos &amp; Content License</h2>
              <p>
                You retain ownership of every dog photo you upload. By uploading
                photos to DogsOfEA, you confirm you own them (or have permission
                to share them) and grant{" "}
                <strong>Silicaport Technologies</strong> permission to store,
                compress for faster mobile loading, and display them on
                DogsOfEA.
              </p>
            </section>

            <section className="legal-section">
              <h2>3. Prohibited Conduct &amp; Animal Welfare</h2>
              <ul>
                <li>No stolen photos, fake listings, or deceptive pricing.</li>
                <li>
                  Zero tolerance for animal cruelty, dog fighting, neglect, or
                  illegal wildlife trade.
                </li>
                <li>
                  Sellers must follow applicable local animal welfare,
                  vaccination, and ownership laws in their country.
                </li>
              </ul>
            </section>

            <section className="legal-section">
              <h2>4. Moderation &amp; Termination</h2>
              <p>
                Silicaport Technologies reserves the right to remove listings or
                suspend accounts on DogsOfEA that violate these Terms or put
                members or animals at risk.
              </p>
            </section>

            {isAuthenticated && user && (
              <div className="legal-consent-box">
                {user.terms_accepted ? (
                  <div className="legal-accepted-row">
                    <CheckCircle2 size={18} />
                    <span>
                      You accepted these Terms of Service
                      {user.terms_accepted_at
                        ? ` on ${new Date(user.terms_accepted_at).toLocaleDateString()}`
                        : ""}
                      .
                    </span>
                  </div>
                ) : (
                  <div className="legal-accept-form">
                    <label className="inline-check">
                      <input
                        type="checkbox"
                        checked={checkedTerms}
                        onChange={(e) => setCheckedTerms(e.target.checked)}
                      />
                      <span>
                        I have read and agree to the DogsOfEA Terms of Service
                        and Privacy Policy operated by Silicaport Technologies.
                      </span>
                    </label>
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      disabled={!checkedTerms || isBusy}
                      onClick={() => void handleAcceptOnPage()}
                    >
                      <Scale size={15} />
                      <span>{isBusy ? "Saving..." : "Accept Terms"}</span>
                    </button>
                  </div>
                )}
              </div>
            )}
          </>
        )}

        {activeDoc === "cookies" && (
          <>
            <header className="legal-header">
              <span className="pill-tag">Silicaport Technologies</span>
              <h1>Cookie Policy</h1>
              <p className="legal-lead">
                This Cookie Policy explains how{" "}
                <strong>Silicaport Technologies</strong> uses cookies on
                DogsOfEA to keep your account protected and improve browsing.
              </p>
            </header>

            <section className="legal-section">
              <h2>1. Essential Cookies (Always Active)</h2>
              <p>
                Needed to complete Google Sign-In safely, keep your account
                signed in across visits, and remember your cookie choices.
              </p>
            </section>

            <section className="legal-section">
              <h2>2. Preference Cookies (Optional)</h2>
              <p>
                If enabled, remembers your dog showcase search filters (such as
                breed, city, vaccinations, and sort order) for up to 30 days.
                Turning Preference Cookies off clears saved filters right away.
              </p>
            </section>

            <section className="legal-section">
              <h2>3. Discovery Insights (Optional)</h2>
              <p>
                Helps Silicaport Technologies understand popular East African
                breeds and improve search relevance without advertising
                trackers.
              </p>
            </section>

            <div style={{ marginTop: 18 }}>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={openPreferencesModal}
              >
                <Cookie size={15} />
                <span>Manage Cookie Preferences</span>
              </button>
            </div>
          </>
        )}

        {activeDoc === "safety" && (
          <>
            <header className="legal-header">
              <span className="pill-tag">Marketplace &amp; Animal Safety</span>
              <h1>Safety &amp; Marketplace Disclaimer</h1>
              <p className="legal-lead">
                DogsOfEA, developed and operated by{" "}
                <strong>Silicaport Technologies</strong>, connects dog lovers,
                owners, and kennels across East Africa. Please follow these
                safety guidelines whenever inquiring about a dog listed For
                Sale.
              </p>
            </header>

            <section className="legal-section">
              <h2>1. Showcase &amp; Listing Directory Only</h2>
              <p>
                DogsOfEA and <strong>Silicaport Technologies</strong> provide a
                showcase and community directory only. We do{" "}
                <strong>not</strong> process payments, hold escrow funds,
                inspect animals in person, or independently verify vaccination
                claims, pedigree papers, or health status. All agreements are
                strictly between the dog owner/kennel and the interested party.
              </p>
            </section>

            <section className="legal-section">
              <h2>2. Buyer &amp; Seller Safety Tips</h2>
              <ul>
                <li>
                  Always inspect the dog in person and review the official
                  veterinary vaccination card before making any payment.
                </li>
                <li>
                  Avoid sending advance mobile money transfers (M-Pesa, Airtel
                  Money, MTN MoMo, etc.) to people you have not verified in
                  person.
                </li>
                <li>
                  Meet in safe, daytime locations or visit established kennels
                  with a friend or trusted veterinarian.
                </li>
              </ul>
            </section>

            <section className="legal-section">
              <h2>3. Reporting Concerns</h2>
              <p>
                To report a suspected scam, stolen photos, or animal welfare
                concern, email <strong>Silicaport Technologies</strong> at{" "}
                <strong>safety@silicaport.com</strong> with the member&apos;s
                username and dog name.
              </p>
            </section>
          </>
        )}
      </article>
    </div>
  );
}
