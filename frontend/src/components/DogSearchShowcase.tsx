import {
  Building2,
  ChevronLeft,
  ChevronRight,
  Cookie,
  Images,
  RotateCcw,
  Search,
  SlidersHorizontal,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { useAuth } from "../context/AuthContext";
import { useCookieConsent } from "../context/CookieConsentContext";
import { ApiClientError } from "../services/apiClient";
import { cookieService } from "../services/cookieService";
import { dogService } from "../services/dogService";
import type { AccountType } from "../types/auth";
import {
  EAST_AFRICAN_CURRENCIES,
  type DogDetail,
  type DogPagination,
  type DogSortOption,
  type EastAfricanCurrency,
} from "../types/dog";
import { AdaptiveDogImage } from "./AdaptiveDogImage";
import { BrandMark } from "./BrandMark";
import { DogDetailModal } from "./DogDetailModal";

interface DogSearchShowcaseProps {
  refreshTrigger?: number;
  defaultMineOnly?: boolean;
  onEditDog?: (dog: DogDetail) => void;
  onRegisterClick?: () => void;
  onSelectOwner?: (username: string) => void;
}

export function DogSearchShowcase({
  refreshTrigger = 0,
  defaultMineOnly = false,
  onEditDog,
  onRegisterClick,
  onSelectOwner,
}: DogSearchShowcaseProps) {
  const { isAuthenticated, health } = useAuth();
  const { consent } = useCookieConsent();

  const savedPrefs = useRef(cookieService.readSearchPreferences()).current;

  const [q, setQ] = useState(savedPrefs?.q ?? "");
  const [breed, setBreed] = useState(savedPrefs?.breed ?? "");
  const [location, setLocation] = useState(savedPrefs?.location ?? "");
  const [vaccine, setVaccine] = useState(savedPrefs?.vaccine ?? "");
  const [dobFrom, setDobFrom] = useState("");
  const [dobTo, setDobTo] = useState("");
  const [unnamedOnly, setUnnamedOnly] = useState(false);
  const [forSaleOnly, setForSaleOnly] = useState(false);
  const [currencyFilter, setCurrencyFilter] = useState<EastAfricanCurrency | "">(
    ""
  );
  const [accountTypeFilter, setAccountTypeFilter] = useState<AccountType | "">(
    ""
  );
  const [mineOnly, setMineOnly] = useState(defaultMineOnly);
  const [sort, setSort] = useState<DogSortOption>(
    (savedPrefs?.sort as DogSortOption) || "newest"
  );
  const [page, setPage] = useState(1);

  const [filtersOpen, setFiltersOpen] = useState(false);
  const [dogs, setDogs] = useState<DogDetail[]>([]);
  const [pagination, setPagination] = useState<DogPagination>({
    page: 1,
    per_page: 12,
    total: 0,
    total_pages: 1,
    has_next: false,
    has_prev: false,
  });
  const [isLoading, setIsLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [selectedDog, setSelectedDog] = useState<DogDetail | null>(null);

  useEffect(() => {
    if (!consent.preferences) return;
    cookieService.saveSearchPreferences({
      q,
      breed,
      location,
      vaccine,
      sort,
    });
  }, [consent.preferences, q, breed, location, vaccine, sort]);

  const fetchDogs = useCallback(async () => {
    setIsLoading(true);
    setErrorMsg(null);
    try {
      const res = await dogService.searchDogs({
        q,
        breed,
        location,
        vaccine,
        dob_from: dobFrom,
        dob_to: dobTo,
        unnamed: unnamedOnly,
        for_sale: forSaleOnly,
        currency: currencyFilter,
        account_type: accountTypeFilter,
        mine: isAuthenticated && mineOnly,
        sort,
        page,
        per_page: 12,
      });
      setDogs(res.data.dogs);
      setPagination(res.data.pagination);
    } catch (err) {
      setErrorMsg(
        err instanceof ApiClientError
          ? err.message
          : "Unable to load dogs right now."
      );
    } finally {
      setIsLoading(false);
    }
  }, [
    q,
    breed,
    location,
    vaccine,
    dobFrom,
    dobTo,
    unnamedOnly,
    forSaleOnly,
    currencyFilter,
    accountTypeFilter,
    mineOnly,
    isAuthenticated,
    sort,
    page,
  ]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void fetchDogs();
    }, 240);
    return () => window.clearTimeout(timer);
  }, [fetchDogs, refreshTrigger]);

  const handleResetFilters = () => {
    setQ("");
    setBreed("");
    setLocation("");
    setVaccine("");
    setDobFrom("");
    setDobTo("");
    setUnnamedOnly(false);
    setForSaleOnly(false);
    setCurrencyFilter("");
    setAccountTypeFilter("");
    setMineOnly(defaultMineOnly);
    setSort("newest");
    setPage(1);
    if (consent.preferences) {
      cookieService.clearSearchPreferences();
    }
  };

  const handleDelete = async (dog: DogDetail) => {
    const label = dog.name ?? "this unnamed dog";
    if (!window.confirm(`Remove ${label} from the showcase?`)) return;
    setDeletingId(dog.id);
    try {
      await dogService.deleteDog(dog.id);
      if (selectedDog?.id === dog.id) {
        setSelectedDog(null);
      }
      await fetchDogs();
    } catch (err) {
      setErrorMsg(
        err instanceof ApiClientError ? err.message : "Failed to remove dog."
      );
    } finally {
      setDeletingId(null);
    }
  };

  const hasActiveFilters = Boolean(
    q ||
      breed ||
      location ||
      vaccine ||
      dobFrom ||
      dobTo ||
      unnamedOnly ||
      forSaleOnly ||
      currencyFilter ||
      accountTypeFilter ||
      mineOnly
  );

  return (
    <section className="search-showcase">
      <div className="section-header">
        <div>
          <h2 className="section-title">Search Dogs Showcase</h2>
          <p className="section-subtitle">
            Tap any dog photo to view their full profile, vaccinations, and
            owner contacts.
          </p>
        </div>

        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 10,
            flexWrap: "wrap",
          }}
        >
          {consent.preferences && (
            <span className="pill-tag" title="Preference cookies enabled">
              <Cookie size={13} />
              <span>Filters Remembered</span>
            </span>
          )}
          <span className="pill-tag">
            {pagination.total} {pagination.total === 1 ? "Dog" : "Dogs"}
          </span>
        </div>
      </div>

      {/* Search Bar & Filter Panel */}
      <div className="card search-toolbar">
        <div className="search-main-row">
          <div className="search-input-wrap">
            <Search size={18} className="search-input-icon" />
            <input
              type="search"
              className="search-input"
              placeholder="Search by name, kennel, breed, city, or vaccination..."
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                setPage(1);
              }}
            />
          </div>

          <select
            aria-label="Sort dogs"
            className="select-input search-sort-select"
            value={sort}
            onChange={(e) => {
              setSort(e.target.value as DogSortOption);
              setPage(1);
            }}
          >
            <option value="newest">Newest Added</option>
            <option value="dob_desc">Youngest First</option>
            <option value="dob_asc">Oldest First</option>
            <option value="name_asc">Name (A–Z)</option>
            <option value="oldest">Earliest Added</option>
          </select>

          <button
            type="button"
            className={`btn btn-secondary btn-sm ${filtersOpen ? "is-open-filter" : ""}`}
            onClick={() => setFiltersOpen((v) => !v)}
          >
            <SlidersHorizontal size={15} />
            <span>Filters</span>
          </button>

          {hasActiveFilters && (
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={handleResetFilters}
            >
              <RotateCcw size={14} />
              <span>Reset</span>
            </button>
          )}
        </div>

        {filtersOpen && (
          <div className="search-filters-panel">
            <div className="form-grid-3">
              <div className="form-field">
                <label className="form-label-sm" htmlFor="filter-breed">
                  Breed
                </label>
                <input
                  id="filter-breed"
                  type="text"
                  className="text-input"
                  placeholder="e.g. Basenji, Ridgeback"
                  value={breed}
                  onChange={(e) => {
                    setBreed(e.target.value);
                    setPage(1);
                  }}
                />
              </div>

              <div className="form-field">
                <label className="form-label-sm" htmlFor="filter-location">
                  Location / City
                </label>
                <input
                  id="filter-location"
                  type="text"
                  className="text-input"
                  placeholder="e.g. Nairobi, Kampala"
                  value={location}
                  onChange={(e) => {
                    setLocation(e.target.value);
                    setPage(1);
                  }}
                />
              </div>

              <div className="form-field">
                <label className="form-label-sm" htmlFor="filter-vaccine">
                  Vaccination
                </label>
                <input
                  id="filter-vaccine"
                  type="text"
                  className="text-input"
                  placeholder="e.g. Rabies, DHPP"
                  value={vaccine}
                  onChange={(e) => {
                    setVaccine(e.target.value);
                    setPage(1);
                  }}
                />
              </div>
            </div>

            <div className="search-filters-bottom">
              <div className="dob-range-group">
                <label className="form-label-sm" htmlFor="filter-dob-from">
                  Born From
                  <input
                    id="filter-dob-from"
                    type="month"
                    className="text-input"
                    value={dobFrom}
                    onChange={(e) => {
                      setDobFrom(e.target.value);
                      setPage(1);
                    }}
                  />
                </label>

                <label className="form-label-sm" htmlFor="filter-dob-to">
                  Born To
                  <input
                    id="filter-dob-to"
                    type="month"
                    className="text-input"
                    value={dobTo}
                    onChange={(e) => {
                      setDobTo(e.target.value);
                      setPage(1);
                    }}
                  />
                </label>

                <label className="form-label-sm" htmlFor="filter-currency">
                  Currency
                  <select
                    id="filter-currency"
                    className="select-input"
                    value={currencyFilter}
                    onChange={(e) => {
                      const val = e.target.value as EastAfricanCurrency | "";
                      setCurrencyFilter(val);
                      if (val) setForSaleOnly(true);
                      setPage(1);
                    }}
                  >
                    <option value="">All Currencies</option>
                    {EAST_AFRICAN_CURRENCIES.map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.code} ({c.country})
                      </option>
                    ))}
                  </select>
                </label>

                <label className="form-label-sm" htmlFor="filter-account-type">
                  Listed By
                  <select
                    id="filter-account-type"
                    className="select-input"
                    value={accountTypeFilter}
                    onChange={(e) => {
                      setAccountTypeFilter(e.target.value as AccountType | "");
                      setPage(1);
                    }}
                  >
                    <option value="">All Members</option>
                    <option value="kennel">Kennels Only</option>
                    <option value="individual">Individuals Only</option>
                  </select>
                </label>
              </div>

              <div className="filter-toggles">
                <label className="inline-check">
                  <input
                    type="checkbox"
                    checked={forSaleOnly}
                    onChange={(e) => {
                      setForSaleOnly(e.target.checked);
                      if (!e.target.checked) setCurrencyFilter("");
                      setPage(1);
                    }}
                  />
                  <span>For Sale only</span>
                </label>

                <label className="inline-check">
                  <input
                    type="checkbox"
                    checked={unnamedOnly}
                    onChange={(e) => {
                      setUnnamedOnly(e.target.checked);
                      setPage(1);
                    }}
                  />
                  <span>Unnamed dogs only</span>
                </label>

                {isAuthenticated && (
                  <label className="inline-check">
                    <input
                      type="checkbox"
                      checked={mineOnly}
                      onChange={(e) => {
                        setMineOnly(e.target.checked);
                        setPage(1);
                      }}
                    />
                    <span>Only my dogs</span>
                  </label>
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Results Area — Clean Photo-Only Tiles */}
      {errorMsg && (
        <div className="auth-offline-note" style={{ marginBottom: 18 }}>
          {errorMsg}
        </div>
      )}

      {isLoading ? (
        <div className="photo-showcase-grid">
          {[1, 2, 3, 4, 5, 6].map((n) => (
            <div key={n} className="dog-photo-tile is-skeleton" />
          ))}
        </div>
      ) : dogs.length === 0 ? (
        <div className="card empty-showcase">
          <div className="empty-icon-wrap">
            <BrandMark size={30} />
          </div>
          <h3 className="dog-name" style={{ fontSize: "1.25rem", marginBottom: 6 }}>
            {hasActiveFilters
              ? "No dogs match your search"
              : health.status === "offline"
                ? "Service is currently offline"
                : "No dogs registered yet"}
          </h3>
          <p className="section-subtitle" style={{ maxWidth: 460, margin: "0 auto 18px" }}>
            {hasActiveFilters
              ? "Try adjusting your keyword, breed, vaccination, or price filters."
              : isAuthenticated
                ? "Be the first to add your dog to the DogsOfEA showcase!"
                : "Sign in with Google above to register the first dog in the East African showcase."}
          </p>
          <div style={{ display: "flex", gap: 10, justifyContent: "center", flexWrap: "wrap" }}>
            {hasActiveFilters && (
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={handleResetFilters}
              >
                Clear Filters
              </button>
            )}
            {isAuthenticated && onRegisterClick && (
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={onRegisterClick}
              >
                Register Your Dog
              </button>
            )}
          </div>
        </div>
      ) : (
        <>
          <div className="photo-showcase-grid">
            {dogs.map((dog) => {
              const coverPhoto = dog.photos?.[0] ?? null;
              const dogLabel = dog.name ?? "Unnamed Companion";
              const photoCount = dog.photos?.length ?? 0;
              const kennelLabel =
                dog.owner?.account_type === "kennel" && dog.owner?.kennel_name
                  ? dog.owner.kennel_name
                  : null;

              return (
                <button
                  key={dog.id}
                  type="button"
                  className="dog-photo-tile"
                  onClick={() => setSelectedDog(dog)}
                  aria-label={`View details for ${dogLabel}${kennelLabel ? ` from ${kennelLabel}` : ""}`}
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
                      <span>{kennelLabel ?? dogLabel}</span>
                    </div>
                  )}

                  {kennelLabel && (
                    <span className="tile-kennel-badge">
                      <Building2 size={11} />
                      <span>{kennelLabel}</span>
                    </span>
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

      {selectedDog && (
        <DogDetailModal
          dog={selectedDog}
          deleting={deletingId === selectedDog.id}
          onClose={() => setSelectedDog(null)}
          onSelectOwner={onSelectOwner}
          onEdit={onEditDog}
          onDelete={(dog) => void handleDelete(dog)}
        />
      )}
    </section>
  );
}
