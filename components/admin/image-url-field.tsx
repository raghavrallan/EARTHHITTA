"use client";

import { useRef, useState, useTransition, type ChangeEvent } from "react";
import { uploadCatalogImage } from "@/app/admin/actions";
import { fieldClass, quietButton } from "@/components/ui/forms";
import type { CatalogImageFolder } from "@/lib/storage/product-images";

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
  const fileRef = useRef<HTMLInputElement>(null);
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState<string | null>(null);
  const [tone, setTone] = useState<"ok" | "error">("ok");

  function onPickFile() {
    fileRef.current?.click();
  }

  function onFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) {
      return;
    }

    setMessage(null);
    startTransition(async () => {
      try {
        const body = new FormData();
        body.set("folder", folder);
        body.set("file", file);
        const result = await uploadCatalogImage(body);
        if ("error" in result) {
          setTone("error");
          setMessage(result.error);
          return;
        }
        if (urlRef.current) {
          urlRef.current.value = result.url;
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
        />
      </label>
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
