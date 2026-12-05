import {
  Calendar,
  Crop,
  ImagePlus,
  Info,
  Plus,
  Save,
  Star,
  Syringe,
  Tag,
  Trash2,
  X,
} from "lucide-react";
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
  type FormEvent,
} from "react";
import { useAuth } from "../context/AuthContext";
import { ApiClientError } from "../services/apiClient";
import { dogService } from "../services/dogService";
import {
  EAST_AFRICAN_CURRENCIES,
  type CreateDogPayload,
  type DogDetail,
  type DogPhoto,
  type EastAfricanCurrency,
} from "../types/dog";
import { AdaptiveDogImage } from "./AdaptiveDogImage";
import { PhotoCropModal } from "./PhotoCropModal";

const MAX_PHOTOS = 10;
const MAX_PHOTO_BYTES = 20 * 1024 * 1024; // 20 MB
const ACCEPTED_MIME_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
]);

const MONTHS = [
  { value: "01", label: "January" },
  { value: "02", label: "February" },
  { value: "03", label: "March" },
  { value: "04", label: "April" },
  { value: "05", label: "May" },
  { value: "06", label: "June" },
  { value: "07", label: "July" },
  { value: "08", label: "August" },
  { value: "09", label: "September" },
  { value: "10", label: "October" },
  { value: "11", label: "November" },
  { value: "12", label: "December" },
];

const COMMON_VACCINES = [
  "Rabies",
  "DHPP",
  "Parvovirus",
  "Distemper",
  "Bordetella",
  "Leptospirosis",
  "Adenovirus",
];

const STANDARD_META_KEYS = new Set([
  "breed",
  "location",
  "sex",
  "coat_color",
  "weight_kg",
  "temperament",
  "for_sale",
  "currency",
  "price",
]);

const VALID_EA_CODES = new Set<string>(
  EAST_AFRICAN_CURRENCIES.map((c) => c.code)
);

interface CustomMetaEntry {
  id: string;
  key: string;
  value: string;
}

interface PendingPhoto {
  id: string;
  file: File;
  previewUrl: string;
}

interface DogRegistrationFormProps {
  editingDog?: DogDetail | null;
  onSuccess: (dog: DogDetail, mode: "created" | "updated") => void;
  onCancelEdit?: () => void;
  onOpenContacts?: () => void;
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function parseInitialDob(dob?: string): { year: string; month: string } {
  if (dob && /^\d{4}-\d{2}$/.test(dob)) {
    const [year, month] = dob.split("-");
    return { year, month };
  }
  const now = new Date();
  return {
    year: String(now.getFullYear()),
    month: String(now.getMonth() + 1).padStart(2, "0"),
  };
}

function parseInitialCurrency(raw: unknown): EastAfricanCurrency | "" {
  if (typeof raw === "string" && VALID_EA_CODES.has(raw.toUpperCase())) {
    return raw.toUpperCase() as EastAfricanCurrency;
  }
  return "";
}

function extractCustomMeta(meta?: Record<string, unknown>): CustomMetaEntry[] {
  if (!meta) return [];
  return Object.entries(meta)
    .filter(([k]) => !STANDARD_META_KEYS.has(k))
    .map(([key, val], idx) => ({
      id: `meta-${idx}-${key}`,
      key,
      value: typeof val === "string" ? val : JSON.stringify(val),
    }));
}

export function DogRegistrationForm({
  editingDog = null,
  onSuccess,
  onCancelEdit,
  onOpenContacts,
}: DogRegistrationFormProps) {
  const { user } = useAuth();
  const initialDob = parseInitialDob(editingDog?.dob);
  const initialMeta = editingDog?.meta_data ?? {};

  const [isUnnamed, setIsUnnamed] = useState<boolean>(
    editingDog ? editingDog.name === null : false
  );
  const [name, setName] = useState<string>(editingDog?.name ?? "");
  const [dobYear, setDobYear] = useState<string>(initialDob.year);
  const [dobMonth, setDobMonth] = useState<string>(initialDob.month);
  const [description, setDescription] = useState<string>(
    editingDog?.description ?? ""
  );
  const [vaccines, setVaccines] = useState<string[]>(
    editingDog?.vaccines ?? ["Rabies"]
  );
  const [vaccineInput, setVaccineInput] = useState("");

  const [breed, setBreed] = useState<string>(
    typeof initialMeta.breed === "string" ? initialMeta.breed : ""
  );
  const [location, setLocation] = useState<string>(
    typeof initialMeta.location === "string" ? initialMeta.location : ""
  );
  const [sex, setSex] = useState<string>(
    typeof initialMeta.sex === "string" ? initialMeta.sex : ""
  );
  const [coatColor, setCoatColor] = useState<string>(
    typeof initialMeta.coat_color === "string" ? initialMeta.coat_color : ""
  );
  const [weightKg, setWeightKg] = useState<string>(
    initialMeta.weight_kg !== undefined && initialMeta.weight_kg !== null
      ? String(initialMeta.weight_kg)
      : ""
  );
  const [temperament, setTemperament] = useState<string>(
    typeof initialMeta.temperament === "string" ? initialMeta.temperament : ""
  );

  // For Sale clause (choose East African currency first, then price)
  const [forSale, setForSale] = useState<boolean>(
    Boolean(initialMeta.for_sale)
  );
  const [currency, setCurrency] = useState<EastAfricanCurrency | "">(
    parseInitialCurrency(initialMeta.currency)
  );
  const [price, setPrice] = useState<string>(
    initialMeta.price !== undefined && initialMeta.price !== null
      ? String(initialMeta.price)
      : ""
  );

  const [customMeta, setCustomMeta] = useState<CustomMetaEntry[]>(() =>
    extractCustomMeta(editingDog?.meta_data)
  );

  // Photos (up to 4 total, max 20 MB each)
  const [existingPhotos, setExistingPhotos] = useState<DogPhoto[]>(
    editingDog?.photos ?? []
  );
  const [pendingPhotos, setPendingPhotos] = useState<PendingPhoto[]>([]);
  const [cropSession, setCropSession] = useState<{
    files: File[];
    replacePendingId?: string;
  } | null>(null);
  const [primaryPendingId, setPrimaryPendingId] = useState<string | null>(null);
  const [photoActionId, setPhotoActionId] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const pendingRef = useRef<PendingPhoto[]>([]);
  pendingRef.current = pendingPhotos;

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitStage, setSubmitStage] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      for (const item of pendingRef.current) {
        URL.revokeObjectURL(item.previewUrl);
      }
    };
  }, []);

  const currentYear = new Date().getFullYear();
  const currentMonth = new Date().getMonth() + 1;

  const totalPhotoCount = existingPhotos.length + pendingPhotos.length;
  const remainingPhotoSlots = Math.max(0, MAX_PHOTOS - totalPhotoCount);

  const hasAnyContact = Boolean(
    user?.contacts?.phone ||
      user?.contacts?.email ||
      user?.contacts?.instagram_url
  );

  const yearOptions = useMemo(() => {
    const years: string[] = [];
    for (let y = currentYear; y >= 1995; y -= 1) {
      years.push(String(y));
    }
    return years;
  }, [currentYear]);

  const queueFiles = (incoming: FileList | File[]) => {
    setErrorMsg(null);
    const list = Array.from(incoming);
    if (list.length === 0) return;

    const slots = MAX_PHOTOS - (existingPhotos.length + pendingPhotos.length);
    if (slots <= 0) {
      setErrorMsg(`You can upload at most ${MAX_PHOTOS} photos per dog.`);
      return;
    }

    const acceptedFiles: File[] = [];
    const warnings: string[] = [];

    for (const file of list) {
      if (acceptedFiles.length >= slots) {
        warnings.push(
          `Only ${MAX_PHOTOS} photos are allowed per dog — extra files were skipped.`
        );
        break;
      }
      if (!ACCEPTED_MIME_TYPES.has(file.type)) {
        warnings.push(
          `"${file.name}" is not a supported image (use JPG, PNG, or WebP).`
        );
        continue;
      }
      if (file.size > MAX_PHOTO_BYTES) {
        warnings.push(
          `"${file.name}" is ${formatFileSize(file.size)} — maximum photo size is 20 MB.`
        );
        continue;
      }
      acceptedFiles.push(file);
    }

    if (warnings.length > 0) {
      setErrorMsg(warnings[0]);
    }

    if (acceptedFiles.length > 0) {
      setCropSession({ files: acceptedFiles });
    }
  };

  const handleCropComplete = (processedFiles: File[]) => {
    if (!cropSession) return;

    if (cropSession.replacePendingId && processedFiles[0]) {
      const targetId = cropSession.replacePendingId;
      const updatedFile = processedFiles[0];
      const nextUrl = URL.createObjectURL(updatedFile);
      setPendingPhotos((prev) =>
        prev.map((item) => {
          if (item.id !== targetId) return item;
          URL.revokeObjectURL(item.previewUrl);
          return { ...item, file: updatedFile, previewUrl: nextUrl };
        })
      );
      setCropSession(null);
      return;
    }

    const added: PendingPhoto[] = processedFiles.map((file) => ({
      id: `pending-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      file,
      previewUrl: URL.createObjectURL(file),
    }));

    setPendingPhotos((prev) => {
      const next = [...prev, ...added];
      if (existingPhotos.length === 0 && !primaryPendingId && next.length > 0) {
        setPrimaryPendingId(next[0].id);
      }
      return next;
    });
    setCropSession(null);
  };

  const handleFileInputChange = (event: ChangeEvent<HTMLInputElement>) => {
    if (event.target.files) {
      queueFiles(event.target.files);
      event.target.value = "";
    }
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsDragging(false);
    if (event.dataTransfer.files) {
      queueFiles(event.dataTransfer.files);
    }
  };

  const removePendingPhoto = (id: string) => {
    setPendingPhotos((prev) => {
      const target = prev.find((p) => p.id === id);
      if (target) URL.revokeObjectURL(target.previewUrl);
      const next = prev.filter((p) => p.id !== id);
      if (primaryPendingId === id) {
        setPrimaryPendingId(next[0]?.id ?? null);
      }
      return next;
    });
  };

  const handleSetExistingPrimary = async (photo: DogPhoto) => {
    if (!editingDog || photo.is_primary) return;
    setPhotoActionId(photo.id);
    setErrorMsg(null);
    try {
      const res = await dogService.setPrimaryPhoto(editingDog.id, photo.id);
      setExistingPhotos(res.data.dog.photos);
    } catch (err) {
      setErrorMsg(
        err instanceof ApiClientError
          ? err.message
          : "Could not update cover photo."
      );
    } finally {
      setPhotoActionId(null);
    }
  };

  const handleDeleteExistingPhoto = async (photo: DogPhoto) => {
    if (!editingDog) return;
    setPhotoActionId(photo.id);
    setErrorMsg(null);
    try {
      const res = await dogService.deletePhoto(editingDog.id, photo.id);
      setExistingPhotos(res.data.dog.photos);
    } catch (err) {
      setErrorMsg(
        err instanceof ApiClientError
          ? err.message
          : "Could not delete photo."
      );
    } finally {
      setPhotoActionId(null);
    }
  };

  const toggleVaccine = (label: string) => {
    setVaccines((prev) => {
      const exists = prev.some((v) => v.toLowerCase() === label.toLowerCase());
      if (exists) {
        return prev.filter((v) => v.toLowerCase() !== label.toLowerCase());
      }
      return [...prev, label];
    });
  };

  const addCustomVaccine = () => {
    const trimmed = vaccineInput.trim();
    if (!trimmed) return;
    setVaccines((prev) => {
      if (prev.some((v) => v.toLowerCase() === trimmed.toLowerCase())) {
        return prev;
      }
      return [...prev, trimmed];
    });
    setVaccineInput("");
  };

  const addCustomMetaRow = () => {
    setCustomMeta((prev) => [
      ...prev,
      { id: `custom-${Date.now()}-${prev.length}`, key: "", value: "" },
    ]);
  };

  const updateCustomMetaRow = (
    id: string,
    field: "key" | "value",
    val: string
  ) => {
    setCustomMeta((prev) =>
      prev.map((row) => (row.id === id ? { ...row, [field]: val } : row))
    );
  };

  const removeCustomMetaRow = (id: string) => {
    setCustomMeta((prev) => prev.filter((row) => row.id !== id));
  };

  const buildPayload = (): CreateDogPayload => {
    const meta: Record<string, unknown> = {};
    if (breed.trim()) meta.breed = breed.trim();
    if (location.trim()) meta.location = location.trim();
    if (sex.trim()) meta.sex = sex.trim();
    if (coatColor.trim()) meta.coat_color = coatColor.trim();
    if (weightKg.trim()) {
      const parsedWeight = Number(weightKg);
      if (!Number.isNaN(parsedWeight) && parsedWeight > 0) {
        meta.weight_kg = parsedWeight;
      }
    }
    if (temperament.trim()) meta.temperament = temperament.trim();

    if (forSale) {
      meta.for_sale = true;
      meta.currency = currency;
      meta.price = Number(price);
    } else {
      meta.for_sale = false;
    }

    for (const row of customMeta) {
      const k = row.key.trim();
      const v = row.value.trim();
      if (!k || !v) continue;
      if (v === "true") meta[k] = true;
      else if (v === "false") meta[k] = false;
      else if (!Number.isNaN(Number(v)) && v !== "") meta[k] = Number(v);
      else meta[k] = v;
    }

    return {
      name: isUnnamed ? null : name.trim() || null,
      dob: `${dobYear}-${dobMonth}`,
      description: description.trim() || null,
      vaccines,
      meta_data: meta,
    };
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setErrorMsg(null);

    const selectedYear = Number(dobYear);
    const selectedMonth = Number(dobMonth);
    if (
      selectedYear > currentYear ||
      (selectedYear === currentYear && selectedMonth > currentMonth)
    ) {
      setErrorMsg("Birth month and year cannot be in the future.");
      return;
    }

    if (forSale) {
      if (!currency) {
        setErrorMsg(
          "Please choose an East African currency first (KES, UGX, TZS, RWF, or BIF)."
        );
        return;
      }
      const numericPrice = Number(price);
      if (!price.trim() || Number.isNaN(numericPrice) || numericPrice <= 0) {
        setErrorMsg("Please enter a valid asking price greater than 0.");
        return;
      }
    }

    const payload = buildPayload();
    setIsSubmitting(true);
    setSubmitStage("Saving details...");

    try {
      let savedDog: DogDetail;
      const mode: "created" | "updated" = editingDog ? "updated" : "created";

      if (editingDog) {
        const res = await dogService.updateDog(editingDog.id, payload);
        savedDog = res.data.dog;
      } else {
        const res = await dogService.registerDog(payload);
        savedDog = res.data.dog;
      }

      if (pendingPhotos.length > 0) {
        setSubmitStage(
          `Uploading ${pendingPhotos.length} photo${pendingPhotos.length > 1 ? "s" : ""}...`
        );
        const primaryIndex =
          existingPhotos.length === 0 && primaryPendingId
            ? pendingPhotos.findIndex((p) => p.id === primaryPendingId)
            : undefined;
        const uploadRes = await dogService.uploadPhotos(
          savedDog.id,
          pendingPhotos.map((p) => p.file),
          primaryIndex !== undefined && primaryIndex >= 0
            ? primaryIndex
            : undefined
        );
        savedDog = uploadRes.data.dog;
      }

      for (const item of pendingPhotos) {
        URL.revokeObjectURL(item.previewUrl);
      }
      setPendingPhotos([]);
      setPrimaryPendingId(null);

      if (!editingDog) {
        setIsUnnamed(false);
        setName("");
        setDescription("");
        setVaccines(["Rabies"]);
        setBreed("");
        setLocation("");
        setSex("");
        setCoatColor("");
        setWeightKg("");
        setTemperament("");
        setForSale(false);
        setCurrency("");
        setPrice("");
        setCustomMeta([]);
      }

      onSuccess(savedDog, mode);
    } catch (err) {
      setErrorMsg(
        err instanceof ApiClientError
          ? err.message
          : "Could not save dog details. Please try again."
      );
    } finally {
      setIsSubmitting(false);
      setSubmitStage(null);
    }
  };

  const selectedCurrencyInfo = EAST_AFRICAN_CURRENCIES.find(
    (c) => c.code === currency
  );

  return (
    <form className="card panel-card dog-form" onSubmit={(e) => void handleSubmit(e)}>
      <div className="panel-head">
        <div>
          <h2 className="panel-title">
            {editingDog ? "Edit Dog Profile" : "Register Your Dog"}
          </h2>
          <p className="section-subtitle" style={{ marginTop: 4 }}>
            Add photos, birth month &amp; year, vaccinations, traits, and
            optional For Sale pricing.
          </p>
        </div>
      </div>

      {errorMsg && (
        <div className="auth-offline-note" style={{ marginBottom: 4 }}>
          {errorMsg}
        </div>
      )}

      {/* Dog Photos Upload (Up to 4 photos, max 20 MB each) */}
      <div className="photo-upload-section">
        <div className="form-label-row" style={{ marginBottom: 10 }}>
          <span className="form-label" style={{ margin: 0 }}>
            Dog Photos{" "}
            <span className="muted-tag">
              {totalPhotoCount} of {MAX_PHOTOS} • Up to 20 MB each
            </span>
          </span>
          <span className="muted-tag" style={{ margin: 0 }}>
            Original quality preserved + fast version auto-created
          </span>
        </div>

        {(existingPhotos.length > 0 || pendingPhotos.length > 0) && (
          <div className="photo-preview-grid">
            {existingPhotos.map((photo) => (
              <div key={photo.id} className="photo-thumb-card">
                <AdaptiveDogImage
                  photo={photo}
                  alt={photo.original_filename}
                  className="photo-thumb-media"
                />
                {photo.is_primary && (
                  <span className="photo-cover-pill">
                    <Star size={11} fill="currentColor" />
                    <span>Cover</span>
                  </span>
                )}
                <div className="photo-thumb-bar">
                  <span className="photo-size-label">
                    {formatFileSize(photo.original_size_bytes)}
                  </span>
                  <div className="photo-thumb-actions">
                    {!photo.is_primary && (
                      <button
                        type="button"
                        className="photo-mini-btn"
                        disabled={photoActionId === photo.id}
                        onClick={() => void handleSetExistingPrimary(photo)}
                        title="Set as cover photo"
                      >
                        <Star size={13} />
                      </button>
                    )}
                    <button
                      type="button"
                      className="photo-mini-btn is-danger"
                      disabled={photoActionId === photo.id}
                      onClick={() => void handleDeleteExistingPhoto(photo)}
                      title="Delete photo"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                </div>
              </div>
            ))}

            {pendingPhotos.map((item) => {
              const isCover =
                existingPhotos.length === 0 && primaryPendingId === item.id;
              return (
                <div key={item.id} className="photo-thumb-card is-pending">
                  <img
                    src={item.previewUrl}
                    alt={item.file.name}
                    className="photo-thumb-raw"
                  />
                  {isCover ? (
                    <span className="photo-cover-pill">
                      <Star size={11} fill="currentColor" />
                      <span>Cover</span>
                    </span>
                  ) : (
                    <span className="photo-new-pill">Ready</span>
                  )}
                  <div className="photo-thumb-bar">
                    <span className="photo-size-label">
                      {formatFileSize(item.file.size)}
                    </span>
                    <div className="photo-thumb-actions">
                      <button
                        type="button"
                        className="photo-mini-btn"
                        onClick={() =>
                          setCropSession({
                            files: [item.file],
                            replacePendingId: item.id,
                          })
                        }
                        title="Crop photo (5:4)"
                      >
                        <Crop size={13} />
                      </button>
                      {existingPhotos.length === 0 && !isCover && (
                        <button
                          type="button"
                          className="photo-mini-btn"
                          onClick={() => setPrimaryPendingId(item.id)}
                          title="Set as cover photo"
                        >
                          <Star size={13} />
                        </button>
                      )}
                      <button
                        type="button"
                        className="photo-mini-btn is-danger"
                        onClick={() => removePendingPhoto(item.id)}
                        title="Remove selected photo"
                      >
                        <X size={13} />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {remainingPhotoSlots > 0 && (
          <div
            className={`photo-dropzone ${isDragging ? "is-dragging" : ""}`}
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={handleDrop}
            onClick={() => fileInputRef.current?.click()}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                fileInputRef.current?.click();
              }
            }}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              multiple
              style={{ display: "none" }}
              onChange={handleFileInputChange}
            />
            <div className="photo-dropzone-icon">
              <ImagePlus size={22} />
            </div>
            <div>
              <strong>
                Click to choose photos or drag &amp; drop here
              </strong>
              <p className="photo-dropzone-sub">
                Add up to {remainingPhotoSlots} more photo
                {remainingPhotoSlots === 1 ? "" : "s"} (JPG, PNG, or WebP • max
                20 MB each)
              </p>
            </div>
          </div>
        )}
      </div>

      {/* Name (Optional) + Date of Birth (Month & Year) */}
      <div className="form-grid-2">
        <div className="form-field">
          <div className="form-label-row">
            <label htmlFor="dog-name" className="form-label">
              Dog Name <span className="muted-tag">Optional</span>
            </label>
            <label className="inline-check">
              <input
                type="checkbox"
                checked={isUnnamed}
                onChange={(e) => {
                  setIsUnnamed(e.target.checked);
                  if (e.target.checked) setName("");
                }}
              />
              <span>No name yet</span>
            </label>
          </div>
          <input
            id="dog-name"
            type="text"
            className="text-input"
            placeholder={
              isUnnamed ? "Will appear as Unnamed Companion" : "e.g. Simba, Zuri, Kibo"
            }
            value={name}
            disabled={isUnnamed}
            maxLength={120}
            onChange={(e) => setName(e.target.value)}
          />
        </div>

        <div className="form-field">
          <label className="form-label">
            <Calendar size={14} style={{ verticalAlign: "-2px", marginRight: 6 }} />
            Date of Birth (Month &amp; Year) <span className="required-star">*</span>
          </label>
          <div className="dob-pair">
            <select
              aria-label="Birth Month"
              className="select-input"
              value={dobMonth}
              onChange={(e) => setDobMonth(e.target.value)}
            >
              {MONTHS.map((m) => (
                <option key={m.value} value={m.value}>
                  {m.label}
                </option>
              ))}
            </select>
            <select
              aria-label="Birth Year"
              className="select-input"
              value={dobYear}
              onChange={(e) => setDobYear(e.target.value)}
            >
              {yearOptions.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Description */}
      <div className="form-field">
        <label htmlFor="dog-description" className="form-label">
          About This Dog
        </label>
        <textarea
          id="dog-description"
          className="text-area"
          rows={3}
          maxLength={5000}
          placeholder="Share their personality, favorite spots, story, or special traits..."
          value={description}
          onChange={(e) => setDescription(e.target.value)}
        />
      </div>

      {/* For Sale Clause (East African Currency First -> Price) */}
      <div className={`sale-section ${forSale ? "is-enabled" : ""}`}>
        <div className="form-label-row">
          <label className="inline-check sale-toggle-label">
            <input
              type="checkbox"
              checked={forSale}
              onChange={(e) => {
                setForSale(e.target.checked);
                if (!e.target.checked) {
                  setCurrency("");
                  setPrice("");
                }
              }}
            />
            <Tag size={15} color="#897969" />
            <span>
              <strong>For Sale</strong> — list this dog with an asking price
            </span>
          </label>
          {forSale && selectedCurrencyInfo && (
            <span className="pill-tag">
              {selectedCurrencyInfo.code} • {selectedCurrencyInfo.country}
            </span>
          )}
        </div>

        {forSale && (
          <div className="sale-fields">
            <div className="form-field">
              <label className="form-label-sm">
                Step 1: Choose East African Currency <span className="required-star">*</span>
              </label>
              <div className="currency-grid" role="radiogroup" aria-label="East African Currency">
                {EAST_AFRICAN_CURRENCIES.map((item) => {
                  const selected = currency === item.code;
                  return (
                    <button
                      key={item.code}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      className={`currency-card ${selected ? "is-selected" : ""}`}
                      onClick={() => setCurrency(item.code)}
                    >
                      <span className="currency-code">{item.code}</span>
                      <span className="currency-country">{item.country}</span>
                      <span className="currency-name">{item.name}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="form-field">
              <label htmlFor="sale-price" className="form-label-sm">
                Step 2: Asking Price{" "}
                {!currency && (
                  <span className="muted-tag">(select a currency above first)</span>
                )}
              </label>
              <div className="price-input-group">
                <span className="price-prefix">{currency || "---"}</span>
                <input
                  id="sale-price"
                  type="number"
                  min="1"
                  step="any"
                  className="text-input price-input"
                  disabled={!currency}
                  placeholder={
                    currency
                      ? `Enter price in ${currency} (e.g. 45000)`
                      : "Choose currency above first"
                  }
                  value={price}
                  onChange={(e) => setPrice(e.target.value)}
                />
              </div>
            </div>

            {!hasAnyContact && (
              <div className="sale-contact-hint">
                <Info size={15} style={{ flexShrink: 0, marginTop: 1 }} />
                <span>
                  Add your phone number, contact email, or Instagram in your
                  profile so interested buyers can reach you.
                </span>
                {onOpenContacts && (
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={onOpenContacts}
                  >
                    Add Contacts
                  </button>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Vaccinations */}
      <div className="form-field">
        <label className="form-label">
          <Syringe size={14} style={{ verticalAlign: "-2px", marginRight: 6 }} />
          Vaccinations <span className="muted-tag">{vaccines.length} selected</span>
        </label>

        <div className="vaccine-presets">
          {COMMON_VACCINES.map((vax) => {
            const active = vaccines.some(
              (v) => v.toLowerCase() === vax.toLowerCase()
            );
            return (
              <button
                key={vax}
                type="button"
                className={`chip-btn ${active ? "is-active" : ""}`}
                onClick={() => toggleVaccine(vax)}
              >
                {active ? "✓ " : "+ "}
                {vax}
              </button>
            );
          })}
        </div>

        <div className="inline-add-row">
          <input
            type="text"
            className="text-input"
            placeholder="Add another vaccination (e.g. Canine Influenza)"
            value={vaccineInput}
            maxLength={80}
            onChange={(e) => setVaccineInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                addCustomVaccine();
              }
            }}
          />
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={addCustomVaccine}
          >
            <Plus size={15} />
            <span>Add</span>
          </button>
        </div>

        {vaccines.length > 0 && (
          <div className="selected-chips">
            {vaccines.map((vax) => (
              <span key={vax} className="selected-chip">
                <span>{vax}</span>
                <button
                  type="button"
                  onClick={() => toggleVaccine(vax)}
                  aria-label={`Remove ${vax}`}
                >
                  <X size={12} />
                </button>
              </span>
            ))}
          </div>
        )}
      </div>

      {/* Dog Details & Traits */}
      <div className="meta-section">
        <div className="form-label-row" style={{ marginBottom: 12 }}>
          <span className="form-label" style={{ margin: 0 }}>
            Dog Details &amp; Traits
          </span>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={addCustomMetaRow}
          >
            <Plus size={14} />
            <span>Add Extra Detail</span>
          </button>
        </div>

        <div className="form-grid-3">
          <div className="form-field">
            <label htmlFor="meta-breed" className="form-label-sm">
              Breed
            </label>
            <input
              id="meta-breed"
              type="text"
              className="text-input"
              placeholder="e.g. Rhodesian Ridgeback"
              value={breed}
              onChange={(e) => setBreed(e.target.value)}
            />
          </div>

          <div className="form-field">
            <label htmlFor="meta-location" className="form-label-sm">
              Location / City
            </label>
            <input
              id="meta-location"
              type="text"
              className="text-input"
              placeholder="e.g. Nairobi, Kampala, Arusha"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
            />
          </div>

          <div className="form-field">
            <label htmlFor="meta-sex" className="form-label-sm">
              Sex
            </label>
            <select
              id="meta-sex"
              className="select-input"
              value={sex}
              onChange={(e) => setSex(e.target.value)}
            >
              <option value="">Not specified</option>
              <option value="Male">Male</option>
              <option value="Female">Female</option>
            </select>
          </div>

          <div className="form-field">
            <label htmlFor="meta-coat" className="form-label-sm">
              Coat Color
            </label>
            <input
              id="meta-coat"
              type="text"
              className="text-input"
              placeholder="e.g. Wheaten, Brindle, Black & Tan"
              value={coatColor}
              onChange={(e) => setCoatColor(e.target.value)}
            />
          </div>

          <div className="form-field">
            <label htmlFor="meta-weight" className="form-label-sm">
              Weight (kg)
            </label>
            <input
              id="meta-weight"
              type="number"
              min="0.5"
              max="120"
              step="0.1"
              className="text-input"
              placeholder="e.g. 28.5"
              value={weightKg}
              onChange={(e) => setWeightKg(e.target.value)}
            />
          </div>

          <div className="form-field">
            <label htmlFor="meta-temperament" className="form-label-sm">
              Temperament
            </label>
            <input
              id="meta-temperament"
              type="text"
              className="text-input"
              placeholder="e.g. Friendly, Energetic, Calm"
              value={temperament}
              onChange={(e) => setTemperament(e.target.value)}
            />
          </div>
        </div>

        {customMeta.length > 0 && (
          <div className="custom-meta-list">
            {customMeta.map((row) => (
              <div key={row.id} className="custom-meta-row">
                <input
                  type="text"
                  className="text-input"
                  placeholder="Label (e.g. Kennel Club)"
                  value={row.key}
                  onChange={(e) =>
                    updateCustomMetaRow(row.id, "key", e.target.value)
                  }
                />
                <input
                  type="text"
                  className="text-input"
                  placeholder="Value (e.g. EAKC Registered)"
                  value={row.value}
                  onChange={(e) =>
                    updateCustomMetaRow(row.id, "value", e.target.value)
                  }
                />
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => removeCustomMetaRow(row.id)}
                  aria-label="Remove detail row"
                >
                  <Trash2 size={15} />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="form-actions">
        {editingDog && onCancelEdit && (
          <button
            type="button"
            className="btn btn-secondary"
            onClick={onCancelEdit}
            disabled={isSubmitting}
          >
            Cancel
          </button>
        )}
        <button
          type="submit"
          className="btn btn-primary"
          disabled={isSubmitting}
        >
          <Save size={16} />
          <span>
            {isSubmitting
              ? submitStage || "Saving..."
              : editingDog
                ? "Save Changes"
                : "Register Dog"}
          </span>
        </button>
      </div>

      {cropSession && (
        <PhotoCropModal
          files={cropSession.files}
          onComplete={handleCropComplete}
          onCancel={() => setCropSession(null)}
        />
      )}
    </form>
  );
}
