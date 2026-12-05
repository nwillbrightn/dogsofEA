import {
  Building2,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Instagram,
  Mail,
  MapPin,
  Pencil,
  Phone,
  Syringe,
  Tag,
  Trash2,
  X,
} from "lucide-react";
import { useEffect, useState } from "react";
import { useAuth } from "../context/AuthContext";
import { useNetworkQuality } from "../context/NetworkQualityContext";
import type { DogDetail } from "../types/dog";
import { AdaptiveDogImage } from "./AdaptiveDogImage";
import { BrandMark } from "./BrandMark";

const SHORT_MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

function formatDobAndAge(dob: string): { formatted: string; age: string } {
  const match = /^(\d{4})-(\d{2})$/.exec(dob);
  if (!match) return { formatted: dob, age: "" };
  const year = Number(match[1]);
  const month = Number(match[2]);
  const monthLabel = SHORT_MONTHS[month - 1] ?? match[2];
  const formatted = `${monthLabel} ${year}`;

  const now = new Date();
  const totalMonths = Math.max(
    0,
    (now.getFullYear() - year) * 12 + (now.getMonth() + 1 - month)
  );
  const yrs = Math.floor(totalMonths / 12);
  const mos = totalMonths % 12;

  if (yrs === 0) {
    return { formatted, age: mos <= 1 ? "< 1 mo" : `${mos} mos` };
  }
  if (mos === 0) {
    return { formatted, age: yrs === 1 ? "1 yr" : `${yrs} yrs` };
  }
  return { formatted, age: `${yrs}y ${mos}m` };
}

function formatSalePrice(currency: unknown, price: unknown): string | null {
  if (typeof currency !== "string" || typeof price !== "number") return null;
  const formattedNum = new Intl.NumberFormat("en-US", {
    maximumFractionDigits: 2,
  }).format(price);
  return `${currency.toUpperCase()} ${formattedNum}`;
}

export function formatInstagramHandle(url: string): string {
  try {
    const parsed = new URL(url);
    const seg = parsed.pathname.split("/").filter(Boolean)[0];
    return seg ? `@${seg}` : "Instagram";
  } catch {
    return "Instagram";
  }
}

interface DogDetailModalProps {
  dog: DogDetail;
  deleting?: boolean;
  onClose: () => void;
  onSelectOwner?: (username: string) => void;
  onEdit?: (dog: DogDetail) => void;
  onDelete?: (dog: DogDetail) => void;
}

export function DogDetailModal({
  dog,
  deleting = false,
  onClose,
  onSelectOwner,
  onEdit,
  onDelete,
}: DogDetailModalProps) {
  const { user } = useAuth();
  const { quality } = useNetworkQuality();

  const [activePhotoIndex, setActivePhotoIndex] = useState(0);
  const [forceOriginal, setForceOriginal] = useState(false);

  const photos = dog.photos ?? [];
  const safePhotoIdx = activePhotoIndex < photos.length ? activePhotoIndex : 0;

  useEffect(() => {
    setActivePhotoIndex(0);
    setForceOriginal(false);
  }, [dog.id]);

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      } else if (e.key === "ArrowRight" && photos.length > 1) {
        setActivePhotoIndex((i) => (i + 1) % photos.length);
      } else if (e.key === "ArrowLeft" && photos.length > 1) {
        setActivePhotoIndex((i) => (i - 1 + photos.length) % photos.length);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKey);
    };
  }, [onClose, photos.length]);

  const meta = dog.meta_data ?? {};
  const breed = typeof meta.breed === "string" ? meta.breed : null;
  const location = typeof meta.location === "string" ? meta.location : null;
  const isForSale = meta.for_sale === true;
  const formattedPrice = isForSale
    ? formatSalePrice(meta.currency, meta.price)
    : null;
  const dobInfo = formatDobAndAge(dog.dob);
  const isMine = Boolean(user && dog.owner_id === user.id);

  const extraMeta = Object.entries(meta).filter(
    ([k]) =>
      k !== "breed" &&
      k !== "location" &&
      k !== "for_sale" &&
      k !== "currency" &&
      k !== "price"
  );

  const contacts = dog.owner?.contacts;
  const hasContacts = Boolean(
    contacts?.phone || contacts?.email || contacts?.instagram_url
  );
  const ownerUsername = dog.owner?.username ?? null;
  const ownerDisplayName = dog.owner?.display_name ?? null;
  const isKennel =
    dog.owner?.account_type === "kennel" && Boolean(dog.owner?.kennel_name);
  const ownerKennelName = isKennel ? dog.owner?.kennel_name ?? null : null;

  return (
    <div
      className="modal-backdrop dog-detail-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={dog.name ?? "Dog details"}
      onClick={onClose}
    >
      <div
        className="card dog-detail-modal"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          className="dog-detail-close"
          onClick={onClose}
          aria-label="Close dog details"
        >
          <X size={20} />
        </button>

        {/* Left Column: 5:4 Interactive Photo Gallery */}
        <div className="dog-detail-media-col">
          {photos.length > 0 ? (
            <>
              <div className="dog-detail-photo-stage">
                <AdaptiveDogImage
                  photo={photos[safePhotoIdx]}
                  alt={`${dog.name ?? "Dog"} photo ${safePhotoIdx + 1}`}
                  className="dog-detail-photo-img"
                  forceOriginal={forceOriginal}
                  showQualityBadge
                />

                {photos.length > 1 && (
                  <>
                    <button
                      type="button"
                      className="carousel-arrow is-prev"
                      aria-label="Previous photo"
                      onClick={() =>
                        setActivePhotoIndex(
                          (i) => (i - 1 + photos.length) % photos.length
                        )
                      }
                    >
                      <ChevronLeft size={18} />
                    </button>
                    <button
                      type="button"
                      className="carousel-arrow is-next"
                      aria-label="Next photo"
                      onClick={() =>
                        setActivePhotoIndex((i) => (i + 1) % photos.length)
                      }
                    >
                      <ChevronRight size={18} />
                    </button>
                  </>
                )}
              </div>

              <div className="dog-detail-media-bar">
                {photos.length > 1 ? (
                  <div className="dog-detail-thumbs">
                    {photos.map((p, idx) => (
                      <button
                        key={p.id}
                        type="button"
                        className={`lightbox-thumb-btn ${
                          idx === safePhotoIdx ? "is-active" : ""
                        }`}
                        onClick={() => setActivePhotoIndex(idx)}
                      >
                        <AdaptiveDogImage
                          photo={p}
                          alt={`Photo ${idx + 1}`}
                          className="lightbox-thumb-img"
                        />
                      </button>
                    ))}
                  </div>
                ) : (
                  <span />
                )}

                {quality === "slow" && !forceOriginal && (
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => setForceOriginal(true)}
                  >
                    Load Original Quality
                  </button>
                )}
              </div>
            </>
          ) : (
            <div className="dog-detail-no-photo">
              <BrandMark size={48} />
              <span>No photos uploaded yet</span>
            </div>
          )}
        </div>

        {/* Right Column: Full Dog Details */}
        <div className="dog-detail-info-col">
          <div className="dog-detail-header">
            <div>
              <h2 className="dog-detail-title">
                {dog.name ? (
                  dog.name
                ) : (
                  <span className="unnamed-label">Unnamed Companion</span>
                )}
              </h2>
              <div className="dog-subline" style={{ marginTop: 4 }}>
                <span>{breed || "East African Dog"}</span>
                {location && (
                  <>
                    <span>•</span>
                    <span className="inline-meta-icon">
                      <MapPin size={13} />
                      {location}
                    </span>
                  </>
                )}
              </div>
            </div>

            <span className="dob-badge">
              <Calendar size={12} />
              <span>
                {dobInfo.formatted}
                {dobInfo.age ? ` (${dobInfo.age})` : ""}
              </span>
            </span>
          </div>

          {isForSale && formattedPrice && (
            <div className="sale-price-ribbon">
              <span className="sale-ribbon-tag">
                <Tag size={13} />
                <span>For Sale</span>
              </span>
              <strong className="sale-ribbon-price">{formattedPrice}</strong>
            </div>
          )}

          {dog.description && (
            <div className="dog-meta-block">
              <span className="dog-block-label">About</span>
              <p className="dog-result-desc">{dog.description}</p>
            </div>
          )}

          <div className="dog-meta-block">
            <span className="dog-block-label">
              <Syringe size={12} />
              <span>Vaccinations</span>
            </span>
            {dog.vaccines.length > 0 ? (
              <div className="tag-list">
                {dog.vaccines.map((vax) => (
                  <span key={vax} className="vax-pill">
                    {vax}
                  </span>
                ))}
              </div>
            ) : (
              <span className="muted-inline">None listed</span>
            )}
          </div>

          {extraMeta.length > 0 && (
            <div className="dog-meta-block">
              <span className="dog-block-label">Details &amp; Traits</span>
              <div className="tag-list">
                {extraMeta.map(([k, v]) => (
                  <span key={k} className="meta-pill">
                    <strong>{k.replace(/_/g, " ")}:</strong>{" "}
                    {typeof v === "boolean" ? (v ? "Yes" : "No") : String(v)}
                  </span>
                ))}
              </div>
            </div>
          )}

          {hasContacts && contacts && (
            <div className="dog-meta-block">
              <span className="dog-block-label">Owner Contacts</span>
              <div className="contact-pill-row">
                {contacts.phone && (
                  <a
                    href={`tel:${contacts.phone.replace(/\s+/g, "")}`}
                    className="contact-link-pill"
                  >
                    <Phone size={12} />
                    <span>{contacts.phone}</span>
                  </a>
                )}
                {contacts.email && (
                  <a
                    href={`mailto:${contacts.email}`}
                    className="contact-link-pill"
                  >
                    <Mail size={12} />
                    <span>{contacts.email}</span>
                  </a>
                )}
                {contacts.instagram_url && (
                  <a
                    href={contacts.instagram_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="contact-link-pill"
                  >
                    <Instagram size={12} />
                    <span>{formatInstagramHandle(contacts.instagram_url)}</span>
                  </a>
                )}
              </div>
            </div>
          )}

          <div className="dog-detail-footer">
            <div className="owner-credit-block">
              {ownerKennelName ? (
                <>
                  <div className="owner-kennel-line">
                    <span className="kennel-mini-pill">
                      <Building2 size={11} />
                      <span>Kennel</span>
                    </span>
                    {ownerUsername && onSelectOwner ? (
                      <button
                        type="button"
                        className="owner-handle-link"
                        onClick={() => {
                          onClose();
                          onSelectOwner(ownerUsername);
                        }}
                      >
                        {ownerKennelName}
                      </button>
                    ) : (
                      <strong>{ownerKennelName}</strong>
                    )}
                  </div>
                  <span className="owner-credit">
                    {ownerDisplayName ? `${ownerDisplayName} • ` : ""}
                    {ownerUsername && onSelectOwner ? (
                      <button
                        type="button"
                        className="owner-handle-link"
                        onClick={() => {
                          onClose();
                          onSelectOwner(ownerUsername);
                        }}
                      >
                        @{ownerUsername}
                      </button>
                    ) : (
                      <strong>@{ownerUsername ?? "member"}</strong>
                    )}
                  </span>
                </>
              ) : (
                <span className="owner-credit">
                  Shared by{" "}
                  {ownerDisplayName ? <strong>{ownerDisplayName}</strong> : null}
                  {ownerDisplayName && ownerUsername ? " (" : ""}
                  {ownerUsername && onSelectOwner ? (
                    <button
                      type="button"
                      className="owner-handle-link"
                      onClick={() => {
                        onClose();
                        onSelectOwner(ownerUsername);
                      }}
                    >
                      @{ownerUsername}
                    </button>
                  ) : (
                    <strong>@{ownerUsername ?? "member"}</strong>
                  )}
                  {ownerDisplayName && ownerUsername ? ")" : ""}
                </span>
              )}
            </div>

            {isMine && (onEdit || onDelete) && (
              <div className="owner-actions">
                {onEdit && (
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => {
                      onClose();
                      onEdit(dog);
                    }}
                  >
                    <Pencil size={14} />
                    <span>Edit</span>
                  </button>
                )}
                {onDelete && (
                  <button
                    type="button"
                    className="btn btn-danger-outline btn-sm"
                    disabled={deleting}
                    onClick={() => onDelete(dog)}
                  >
                    <Trash2 size={14} />
                    <span>Remove</span>
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
