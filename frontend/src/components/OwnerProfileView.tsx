import {
  ArrowLeft,
  Building2,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Images,
  Instagram,
  Mail,
  MapPin,
  Phone,
  UserRound,
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { ApiClientError } from "../services/apiClient";
import { dogService } from "../services/dogService";
import { userService } from "../services/userService";
import type { PublicUserProfile } from "../types/auth";
import type { DogDetail, DogPagination } from "../types/dog";
import { AdaptiveDogImage } from "./AdaptiveDogImage";
import { BrandMark } from "./BrandMark";
import { DogDetailModal, formatInstagramHandle } from "./DogDetailModal";

interface OwnerProfileViewProps {
  username: string;
  onBack: () => void;
  onSelectOwner: (username: string) => void;
  onEditDog?: (dog: DogDetail) => void;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "DE";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function formatMemberMonth(value: string | null): string | null {
  if (!value) return null;
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleDateString(undefined, { month: "short", year: "numeric" });
}

export function OwnerProfileView({
  username,
  onBack,
  onSelectOwner,
  onEditDog,
}: OwnerProfileViewProps) {
  const [profile, setProfile] = useState<PublicUserProfile | null>(null);
  const [dogs, setDogs] = useState<DogDetail[]>([]);
  const [pagination, setPagination] = useState<DogPagination>({
    page: 1,
    per_page: 24,
    total: 0,
    total_pages: 1,
    has_next: false,
    has_prev: false,
  });
  const [page, setPage] = useState(1);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [avatarFailed, setAvatarFailed] = useState(false);

  const [selectedDog, setSelectedDog] = useState<DogDetail | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  useEffect(() => {
    setPage(1);
    setAvatarFailed(false);
    setSelectedDog(null);
  }, [username]);

  const loadOwnerShowcase = useCallback(async () => {
    setIsLoading(true);
    setErrorMsg(null);
    try {
      const res = await userService.getPublicProfile(username, page, 24);
      setProfile(res.data.user);
      setDogs(res.data.dogs);
      setPagination(res.data.pagination);
    } catch (err) {
      setProfile(null);
      setDogs([]);
      setErrorMsg(
        err instanceof ApiClientError
          ? err.message
          : "Could not load this member's showcase."
      );
    } finally {
      setIsLoading(false);
    }
  }, [username, page]);

  useEffect(() => {
    void loadOwnerShowcase();
  }, [loadOwnerShowcase]);

  const handleDeleteDog = async (dog: DogDetail) => {
    const label = dog.name ?? "this unnamed dog";
    if (!window.confirm(`Remove ${label} from the showcase?`)) return;
    setDeletingId(dog.id);
    try {
      await dogService.deleteDog(dog.id);
      setSelectedDog(null);
      await loadOwnerShowcase();
    } catch (err) {
      setErrorMsg(
        err instanceof ApiClientError ? err.message : "Failed to remove dog."
      );
    } finally {
      setDeletingId(null);
    }
  };

  const memberSince = formatMemberMonth(profile?.created_at ?? null);
  const contacts = profile?.contacts;
  const hasContacts = Boolean(
    contacts?.phone || contacts?.email || contacts?.instagram_url
  );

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

      {isLoading ? (
        <div className="card center-stage">
          <div className="spinner-ring" />
          <h2 className="auth-card-title">Loading @{username}...</h2>
        </div>
      ) : errorMsg || !profile ? (
        <div className="card center-stage">
          <h2 className="auth-card-title">Member Not Found</h2>
          <p className="auth-card-desc">
            {errorMsg || `We couldn't find a showcase page for @${username}.`}
          </p>
          <button type="button" className="btn btn-primary" onClick={onBack}>
            Return to Showcase
          </button>
        </div>
      ) : (
        <>
          {/* Owner Header Banner */}
          <section className="card owner-profile-card">
            <div className="owner-profile-head">
              <div className="owner-profile-identity">
                <div className="avatar-circle owner-avatar-lg">
                  {profile.avatar_url && !avatarFailed ? (
                    <img
                      src={profile.avatar_url}
                      alt={profile.display_name}
                      referrerPolicy="no-referrer"
                      onError={() => setAvatarFailed(true)}
                    />
                  ) : (
                    <span>{getInitials(profile.display_name)}</span>
                  )}
                </div>

                <div>
                  <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                    <h1 className="owner-profile-name">
                      {profile.account_type === "kennel" && profile.kennel_name
                        ? profile.kennel_name
                        : profile.display_name}
                    </h1>
                    <span className="kennel-mini-pill">
                      {profile.account_type === "kennel" ? (
                        <>
                          <Building2 size={12} />
                          <span>Kennel</span>
                        </>
                      ) : (
                        <>
                          <UserRound size={12} />
                          <span>Individual</span>
                        </>
                      )}
                    </span>
                  </div>
                  <div className="owner-profile-meta">
                    {profile.account_type === "kennel" && profile.kennel_name && (
                      <>
                        <span>Managed by <strong>{profile.display_name}</strong></span>
                        <span>•</span>
                      </>
                    )}
                    <span className="owner-profile-handle">
                      @{profile.username}
                    </span>
                    {profile.location && (
                      <>
                        <span>•</span>
                        <span className="inline-meta-icon">
                          <MapPin size={13} />
                          {profile.location}
                        </span>
                      </>
                    )}
                    {memberSince && (
                      <>
                        <span>•</span>
                        <span className="inline-meta-icon">
                          <Calendar size={13} />
                          Joined {memberSince}
                        </span>
                      </>
                    )}
                  </div>
                </div>
              </div>

              <span className="pill-tag">
                {pagination.total} {pagination.total === 1 ? "Dog" : "Dogs"}
              </span>
            </div>

            {profile.bio && <p className="owner-profile-bio">{profile.bio}</p>}

            {hasContacts && contacts && (
              <div className="contact-pill-row" style={{ marginTop: 14 }}>
                {contacts.phone && (
                  <a
                    href={`tel:${contacts.phone.replace(/\s+/g, "")}`}
                    className="contact-link-pill"
                  >
                    <Phone size={13} />
                    <span>{contacts.phone}</span>
                  </a>
                )}
                {contacts.email && (
                  <a
                    href={`mailto:${contacts.email}`}
                    className="contact-link-pill"
                  >
                    <Mail size={13} />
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
                    <Instagram size={13} />
                    <span>{formatInstagramHandle(contacts.instagram_url)}</span>
                  </a>
                )}
              </div>
            )}
          </section>

          {/* All Dogs by This Owner */}
          <section className="owner-dogs-section">
            <div className="section-header">
              <div>
                <h2 className="section-title">
                  Dogs Shared by{" "}
                  {profile.account_type === "kennel" && profile.kennel_name
                    ? profile.kennel_name
                    : profile.display_name}
                </h2>
                <p className="section-subtitle">
                  Tap any photo to see full details, vaccinations, and pricing.
                </p>
              </div>
            </div>

            {dogs.length === 0 ? (
              <div className="card empty-showcase">
                <div className="empty-icon-wrap">
                  <BrandMark size={30} />
                </div>
                <h3 className="dog-name" style={{ fontSize: "1.2rem" }}>
                  No dogs shared yet
                </h3>
                <p className="section-subtitle">
                  @{profile.username} hasn&apos;t added any dogs to the showcase
                  yet.
                </p>
              </div>
            ) : (
              <>
                <div className="photo-showcase-grid">
                  {dogs.map((dog) => {
                    const coverPhoto = dog.photos?.[0] ?? null;
                    const dogLabel = dog.name ?? "Unnamed Companion";
                    const photoCount = dog.photos?.length ?? 0;

                    return (
                      <button
                        key={dog.id}
                        type="button"
                        className="dog-photo-tile"
                        onClick={() => setSelectedDog(dog)}
                        aria-label={`View details for ${dogLabel}`}
                      >
                        {coverPhoto ? (
                          <AdaptiveDogImage
                            photo={coverPhoto}
                            alt={dogLabel}
                            className="dog-photo-tile-media"
                          />
                        ) : (
                          <div className="dog-photo-tile-empty">
                            <BrandMark size={34} />
                            <span>{dogLabel}</span>
                          </div>
                        )}

                        {photoCount > 1 && (
                          <span className="tile-multi-badge" aria-hidden="true">
                            <Images size={12} />
                            <span>{photoCount}</span>
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>

                {pagination.total_pages > 1 && (
                  <div className="pagination-bar">
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      disabled={!pagination.has_prev}
                      onClick={() => setPage((p) => Math.max(1, p - 1))}
                    >
                      <ChevronLeft size={15} />
                      <span>Previous</span>
                    </button>
                    <span className="pagination-label">
                      Page {pagination.page} of {pagination.total_pages}
                    </span>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      disabled={!pagination.has_next}
                      onClick={() => setPage((p) => p + 1)}
                    >
                      <span>Next</span>
                      <ChevronRight size={15} />
                    </button>
                  </div>
                )}
              </>
            )}
          </section>
        </>
      )}

      {selectedDog && (
        <DogDetailModal
          dog={selectedDog}
          deleting={deletingId === selectedDog.id}
          onClose={() => setSelectedDog(null)}
          onSelectOwner={(nextUsername) => {
            if (nextUsername.toLowerCase() !== username.toLowerCase()) {
              onSelectOwner(nextUsername);
            }
          }}
          onEdit={onEditDog}
          onDelete={(dog) => void handleDeleteDog(dog)}
        />
      )}
    </div>
  );
}
