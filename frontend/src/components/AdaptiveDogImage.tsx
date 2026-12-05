import { useEffect, useState } from "react";
import { useNetworkQuality } from "../context/NetworkQualityContext";
import { resolvePhotoUrl } from "../services/dogService";
import type { DogPhoto } from "../types/dog";

interface AdaptiveDogImageProps {
  photo: DogPhoto;
  alt: string;
  className?: string;
  forceOriginal?: boolean;
  showQualityBadge?: boolean;
}

/**
 * Progressive, network-aware dog photo renderer:
 * 1. Immediately displays the fast compressed version so slow connections load quickly.
 * 2. Watches live internet stability and automatically preloads & swaps in the original-quality
 *    photo in the background once the connection is stable.
 */
export function AdaptiveDogImage({
  photo,
  alt,
  className = "",
  forceOriginal = false,
  showQualityBadge = false,
}: AdaptiveDogImageProps) {
  const { shouldLoadOriginal, quality } = useNetworkQuality();
  const compressedSrc = resolvePhotoUrl(photo.compressed_url);
  const originalSrc = resolvePhotoUrl(photo.original_url);

  const [originalReady, setOriginalReady] = useState(false);

  // Reset loaded state when switching to a different photo
  useEffect(() => {
    setOriginalReady(false);
  }, [photo.id]);

  // Upgrade automatically to original quality whenever internet is stable (or user opens full view)
  useEffect(() => {
    if (!forceOriginal && !shouldLoadOriginal) return;
    if (originalReady) return;

    let cancelled = false;
    const preloader = new Image();
    preloader.decoding = "async";
    preloader.onload = () => {
      if (!cancelled) {
        setOriginalReady(true);
      }
    };
    preloader.src = originalSrc;

    return () => {
      cancelled = true;
      preloader.onload = null;
    };
  }, [forceOriginal, shouldLoadOriginal, originalReady, originalSrc]);

  return (
    <div className={`adaptive-img-wrap ${className}`}>
      {/* Always paint fast compressed image first */}
      <img
        src={compressedSrc}
        alt={alt}
        loading="lazy"
        decoding="async"
        className={`adaptive-img-layer is-compressed ${
          originalReady ? "is-replaced" : ""
        }`}
      />

      {/* Crossfade smoothly into original quality once preloaded on stable internet */}
      {originalReady && (
        <img
          src={originalSrc}
          alt={alt}
          decoding="async"
          className="adaptive-img-layer is-original"
        />
      )}

      {showQualityBadge && (
        <span
          className={`img-quality-badge ${originalReady ? "is-hd" : "is-fast"}`}
          title={
            originalReady
              ? "Showing original full-quality photo"
              : quality === "slow"
                ? "Showing fast lighter photo for slower internet"
                : "Loading full quality..."
          }
        >
          {originalReady ? "Original HD" : "Fast Mode"}
        </span>
      )}
    </div>
  );
}
