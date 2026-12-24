import Image from "next/image";
import { IMAGE_SIZES } from "@/lib/cwv-config";

interface PhotoProps {
  src: string;
  alt: string;
  className?: string;
  /**
   * Preload LCP / above-the-fold images (Next.js 16; replaces deprecated `priority`).
   * Only set on the true hero photograph for the route.
   */
  preload?: boolean;
  sizes?: string;
}

export function Photo({
  src,
  alt,
  className,
  preload = false,
  sizes = IMAGE_SIZES.photoDefault,
}: PhotoProps) {
  return (
    <Image
      src={src}
      alt={alt}
      fill
      preload={preload}
      sizes={sizes}
      className={className ?? "object-cover"}
    />
  );
}
