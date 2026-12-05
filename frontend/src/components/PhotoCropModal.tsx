import {
  Check,
  Crop,
  Move,
  RotateCcw,
  SkipForward,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type WheelEvent as ReactWheelEvent,
} from "react";

const CROP_RATIO = 5 / 4;
const MAX_CANVAS_EDGE = 4096;

interface PhotoCropModalProps {
  files: File[];
  initialIndex?: number;
  onComplete: (processedFiles: File[]) => void;
  onCancel: () => void;
}

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function exportCroppedFile(
  img: HTMLImageElement,
  originalFile: File,
  cropRect: { sx: number; sy: number; sw: number; sh: number }
): Promise<File> {
  return new Promise((resolve, reject) => {
    let outW = Math.max(1, Math.round(cropRect.sw));
    let outH = Math.max(1, Math.round(cropRect.sh));

    if (Math.max(outW, outH) > MAX_CANVAS_EDGE) {
      const scale = MAX_CANVAS_EDGE / Math.max(outW, outH);
      outW = Math.max(1, Math.round(outW * scale));
      outH = Math.max(1, Math.round(outH * scale));
    }

    const canvas = document.createElement("canvas");
    canvas.width = outW;
    canvas.height = outH;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      reject(new Error("Could not initialize image canvas."));
      return;
    }

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(
      img,
      cropRect.sx,
      cropRect.sy,
      cropRect.sw,
      cropRect.sh,
      0,
      0,
      outW,
      outH
    );

    const outputMime =
      originalFile.type === "image/png"
        ? "image/png"
        : originalFile.type === "image/webp"
          ? "image/webp"
          : "image/jpeg";

    const quality = outputMime === "image/png" ? undefined : 0.96;

    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error("Could not export cropped photo."));
          return;
        }
        const croppedFile = new File([blob], originalFile.name, {
          type: outputMime,
          lastModified: Date.now(),
        });
        resolve(croppedFile);
      },
      outputMime,
      quality
    );
  });
}

export function PhotoCropModal({
  files,
  initialIndex = 0,
  onComplete,
  onCancel,
}: PhotoCropModalProps) {
  const [stepIndex, setStepIndex] = useState(initialIndex);
  const [results, setResults] = useState<File[]>([]);

  const [zoom, setZoom] = useState<number>(1);
  const [offset, setOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [naturalSize, setNaturalSize] = useState<{ w: number; h: number } | null>(
    null
  );
  const [frameSize, setFrameSize] = useState<{ w: number; h: number }>({
    w: 440,
    h: 352,
  });
  const [imageUrl, setImageUrl] = useState<string>("");
  const [isApplying, setIsApplying] = useState(false);
  const [cropError, setCropError] = useState<string | null>(null);

  const frameRef = useRef<HTMLDivElement | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const dragStateRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    originX: number;
    originY: number;
  } | null>(null);

  const currentFile = files[stepIndex];

  // Create object URL for the active file being cropped
  useEffect(() => {
    if (!currentFile) return;
    const url = URL.createObjectURL(currentFile);
    setImageUrl(url);
    setNaturalSize(null);
    setZoom(1);
    setOffset({ x: 0, y: 0 });
    setCropError(null);
    return () => {
      URL.revokeObjectURL(url);
    };
  }, [currentFile]);

  // Measure the crop frame accurately whenever ratio or window size changes
  const measureFrame = useCallback(() => {
    const el = frameRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      setFrameSize({ w: rect.width, h: rect.height });
    }
  }, []);

  useLayoutEffect(() => {
    measureFrame();
    window.addEventListener("resize", measureFrame);
    return () => window.removeEventListener("resize", measureFrame);
  }, [measureFrame, stepIndex]);

  // Compute displayed image size that covers the crop box at current zoom
  const baseScale = naturalSize
    ? Math.max(frameSize.w / naturalSize.w, frameSize.h / naturalSize.h)
    : 1;
  const totalScale = baseScale * zoom;
  const dispW = naturalSize ? naturalSize.w * totalScale : frameSize.w;
  const dispH = naturalSize ? naturalSize.h * totalScale : frameSize.h;

  const clampOffset = useCallback(
    (x: number, y: number, nextZoom = zoom) => {
      if (!naturalSize) return { x: 0, y: 0 };
      const bScale = Math.max(
        frameSize.w / naturalSize.w,
        frameSize.h / naturalSize.h
      );
      const nextW = naturalSize.w * bScale * nextZoom;
      const nextH = naturalSize.h * bScale * nextZoom;
      const maxX = Math.max(0, (nextW - frameSize.w) / 2);
      const maxY = Math.max(0, (nextH - frameSize.h) / 2);
      return {
        x: clamp(x, -maxX, maxX),
        y: clamp(y, -maxY, maxY),
      };
    },
    [naturalSize, frameSize.w, frameSize.h, zoom]
  );

  // Re-clamp pan offset whenever frame dimensions or zoom change
  useEffect(() => {
    setOffset((prev) => clampOffset(prev.x, prev.y, zoom));
  }, [clampOffset, zoom, frameSize.w, frameSize.h]);

  const handleZoomChange = (nextZoom: number) => {
    const safeZoom = clamp(Number(nextZoom.toFixed(2)), 1, 3);
    setZoom(safeZoom);
    setOffset((prev) => clampOffset(prev.x, prev.y, safeZoom));
  };

  const handlePointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!naturalSize) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragStateRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      originX: offset.x,
      originY: offset.y,
    };
  };

  const handlePointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragStateRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    const dx = e.clientX - drag.startX;
    const dy = e.clientY - drag.startY;
    setOffset(clampOffset(drag.originX + dx, drag.originY + dy));
  };

  const handlePointerUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (dragStateRef.current?.pointerId === e.pointerId) {
      dragStateRef.current = null;
    }
  };

  const handleWheel = (e: ReactWheelEvent<HTMLDivElement>) => {
    e.preventDefault();
    const delta = e.deltaY < 0 ? 0.12 : -0.12;
    handleZoomChange(zoom + delta);
  };

  const advanceWithFile = (nextFile: File) => {
    const nextResults = [...results, nextFile];
    if (stepIndex + 1 < files.length) {
      setResults(nextResults);
      setStepIndex((i) => i + 1);
    } else {
      onComplete(nextResults);
    }
  };

  const handleApplyCrop = async () => {
    if (!currentFile || !imgRef.current || !naturalSize) return;
    setIsApplying(true);
    setCropError(null);

    try {
      const imgLeft = frameSize.w / 2 - dispW / 2 + offset.x;
      const imgTop = frameSize.h / 2 - dispH / 2 + offset.y;

      const sx = clamp((0 - imgLeft) / totalScale, 0, naturalSize.w - 1);
      const sy = clamp((0 - imgTop) / totalScale, 0, naturalSize.h - 1);
      const sw = clamp(frameSize.w / totalScale, 1, naturalSize.w - sx);
      const sh = clamp(frameSize.h / totalScale, 1, naturalSize.h - sy);

      const cropped = await exportCroppedFile(imgRef.current, currentFile, {
        sx,
        sy,
        sw,
        sh,
      });
      advanceWithFile(cropped);
    } catch {
      setCropError("Could not crop this photo. You can still use the original.");
    } finally {
      setIsApplying(false);
    }
  };

  const handleSkipCurrent = () => {
    if (!currentFile) return;
    advanceWithFile(currentFile);
  };

  const handleSkipAllRemaining = () => {
    const remaining = files.slice(stepIndex);
    onComplete([...results, ...remaining]);
  };

  if (!currentFile) return null;

  return (
    <div
      className="modal-backdrop crop-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="crop-modal-title"
    >
      <div className="card crop-modal-panel">
        <div className="modal-header" style={{ marginBottom: 14 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <div className="cookie-icon-badge">
              <Crop size={18} />
            </div>
            <div>
              <h2 id="crop-modal-title" className="panel-title">
                Crop Photo
                {files.length > 1
                  ? ` (${stepIndex + 1} of ${files.length})`
                  : ""}
              </h2>
              <p className="section-subtitle" style={{ margin: 0 }}>
                Drag to frame your dog or skip to keep the original photo as-is.
              </p>
            </div>
          </div>

          <button
            type="button"
            className="notice-close"
            onClick={onCancel}
            aria-label="Cancel photo selection"
          >
            <X size={18} />
          </button>
        </div>

        {/* Fixed 5:4 Ratio Indicator & Reset */}
        <div className="crop-toolbar">
          <span className="pill-tag">5:4 Showcase Frame</span>

          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => {
              setZoom(1);
              setOffset({ x: 0, y: 0 });
            }}
          >
            <RotateCcw size={13} />
            <span>Reset</span>
          </button>
        </div>

        {cropError && (
          <div className="auth-offline-note" style={{ marginBottom: 12 }}>
            {cropError}
          </div>
        )}

        {/* Interactive Drag & Zoom Crop Frame (Locked 5:4) */}
        <div className="crop-stage-shell">
          <div
            ref={frameRef}
            className="crop-frame"
            style={{
              aspectRatio: "5 / 4",
              width: `min(100%, 460px, calc(46vh * ${CROP_RATIO}))`,
            }}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            onWheel={handleWheel}
          >
            {imageUrl && (
              <img
                ref={imgRef}
                src={imageUrl}
                alt={currentFile.name}
                draggable={false}
                className="crop-image"
                style={{
                  width: `${dispW}px`,
                  height: `${dispH}px`,
                  transform: `translate(calc(-50% + ${offset.x}px), calc(-50% + ${offset.y}px))`,
                }}
                onLoad={(e) => {
                  const target = e.currentTarget;
                  setNaturalSize({
                    w: target.naturalWidth,
                    h: target.naturalHeight,
                  });
                  measureFrame();
                }}
              />
            )}

            {/* Rule-of-thirds overlay guides */}
            <div className="crop-grid-overlay" aria-hidden="true">
              <span className="crop-grid-line h1" />
              <span className="crop-grid-line h2" />
              <span className="crop-grid-line v1" />
              <span className="crop-grid-line v2" />
            </div>

            <span className="crop-drag-hint" aria-hidden="true">
              <Move size={12} />
              <span>Drag to position</span>
            </span>
          </div>
        </div>

        {/* Zoom Slider */}
        <div className="crop-zoom-row">
          <button
            type="button"
            className="photo-mini-btn"
            aria-label="Zoom out"
            onClick={() => handleZoomChange(zoom - 0.15)}
          >
            <ZoomOut size={14} />
          </button>
          <input
            type="range"
            min="1"
            max="3"
            step="0.02"
            value={zoom}
            aria-label="Zoom photo"
            className="crop-zoom-slider"
            onChange={(e) => handleZoomChange(Number(e.target.value))}
          />
          <button
            type="button"
            className="photo-mini-btn"
            aria-label="Zoom in"
            onClick={() => handleZoomChange(zoom + 0.15)}
          >
            <ZoomIn size={14} />
          </button>
          <span className="crop-zoom-value">{Math.round(zoom * 100)}%</span>
        </div>

        {/* Modal Actions */}
        <div className="modal-footer crop-footer">
          <div>
            {files.length > 1 && stepIndex < files.length - 1 && (
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={handleSkipAllRemaining}
                disabled={isApplying}
              >
                Skip All &amp; Keep Originals
              </button>
            )}
          </div>

          <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={handleSkipCurrent}
              disabled={isApplying}
            >
              <SkipForward size={15} />
              <span>Use Original</span>
            </button>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => void handleApplyCrop()}
              disabled={isApplying || !naturalSize}
            >
              <Check size={15} />
              <span>
                {isApplying
                  ? "Cropping..."
                  : stepIndex + 1 < files.length
                    ? "Apply 5:4 & Next"
                    : "Apply 5:4 Crop"}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
