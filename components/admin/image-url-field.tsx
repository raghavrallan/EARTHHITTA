"use client";

import { useRef, useState, useTransition, type ChangeEvent } from "react";
import { createCatalogImageUpload } from "@/app/admin/actions";
import { fieldClass, quietButton } from "@/components/ui/forms";
import {
  PRODUCT_IMAGES_BUCKET,
  type CatalogImageFolder,
  uploadImageRejection,
} from "@/lib/storage/product-images";
import { createBrowserSupabase } from "@/lib/supabase/browser";

export function ImageUrlField({
  name = "imageUrl",
  defaultValue,
  folder,
  label = "Image URL",
  className,
  required = true,
}: {
  name?: string;
  defaultValue?: string;
  folder: CatalogImageFolder;
  label?: string;
  className?: string;
  required?: boolean;
}) {
  const urlRef = useRef<HTMLInputElement>(null);
  const pathRef = useRef<HTMLInputElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState<string | null>(null);
  const [tone, setTone] = useState<"ok" | "error">("ok");

  function onPickFile() {
    fileRef.current?.click();
  }

  function clearStoragePath() {
    if (pathRef.current) {
      pathRef.current.value = "";
    }
  }

  function onFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) {
      return;
    }

    const rejection = uploadImageRejection({ size: file.size, type: file.type });
    if (rejection) {
      setTone("error");
      setMessage(rejection);
      return;
    }

    setMessage(null);
    startTransition(async () => {
      try {
        const prepared = await createCatalogImageUpload({
          folder,
          fileName: file.name,
          type: file.type,
          size: file.size,
        });
        if ("error" in prepared) {
          setTone("error");
          setMessage(prepared.error);
          return;
        }

        const supabase = createBrowserSupabase();
        const { error } = await supabase.storage
          .from(PRODUCT_IMAGES_BUCKET)
          .uploadToSignedUrl(prepared.path, prepared.token, file, {
            contentType: file.type,
            cacheControl: "3600",
          });
        if (error) {
          setTone("error");
          setMessage("The image could not be uploaded.");
          return;
        }

        if (urlRef.current) {
          urlRef.current.value = prepared.publicUrl;
        }
        if (pathRef.current) {
          pathRef.current.value = prepared.path;
        }
        setTone("ok");
        setMessage("Image uploaded. Save the form to keep this URL.");
      } catch {
        setTone("error");
        setMessage("Upload failed. Try again.");
      }
    });
  }

  return (
    <div className={`flex flex-col gap-2 ${className ?? ""}`}>
      <label className="flex flex-col gap-1.5 font-body text-label-sm uppercase tracking-wider text-primary">
        {label}
        <input
          ref={urlRef}
          name={name}
          type="url"
          defaultValue={defaultValue}
          required={required}
          className={fieldClass}
          placeholder="https://…"
          onChange={clearStoragePath}
        />
      </label>
      <input ref={pathRef} type="hidden" name="imageStoragePath" defaultValue="" />
      <div className="flex flex-wrap items-center gap-3">
        <input
          ref={fileRef}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/avif"
          className="sr-only"
          onChange={onFileChange}
        />
        <button type="button" className={quietButton} onClick={onPickFile} disabled={pending}>
          {pending ? "Uploading…" : "Upload image"}
        </button>
        <p className="font-body text-body text-on-surface-variant">JPEG, PNG, WebP, or AVIF · max 5 MB · product-images bucket</p>
      </div>
      {message ? (
        <p
          role={tone === "error" ? "alert" : "status"}
          className={`font-body text-body ${tone === "error" ? "text-tertiary" : "text-primary"}`}
        >
          {message}
        </p>
      ) : null}
    </div>
  );
}
