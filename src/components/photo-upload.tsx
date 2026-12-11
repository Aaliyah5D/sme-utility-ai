"use client";

import { cn } from "@/lib/utils";
import { ImagePlus, Loader2, X } from "lucide-react";
import Image from "next/image";
import { useRef, useState } from "react";

export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
const ALLOWED = ["image/jpeg", "image/png", "image/webp"];

/** Check the file's magic bytes so a renamed file can't pose as an image. */
async function sniffImage(file: File): Promise<boolean> {
  const b = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  const jpeg = b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff;
  const png = b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47;
  const webp = b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50;
  return jpeg || png || webp;
}

export async function validateImageFile(file: File): Promise<string | null> {
  if (!ALLOWED.includes(file.type)) return "Only JPG, PNG or WebP photos are allowed.";
  if (file.size > MAX_UPLOAD_BYTES) return `Photo is too large (${(file.size / 1024 / 1024).toFixed(1)} MB). The limit is 5 MB.`;
  if (file.size < 100) return "This file is empty or corrupted.";
  if (!(await sniffImage(file))) return "This file isn't a valid image.";
  return null;
}

/**
 * Re-encode through a canvas: strips EXIF metadata (including GPS location —
 * POPIA-friendly) and downsizes to keep storage small.
 */
async function compress(file: File, maxDim = 1280, quality = 0.8): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, maxDim / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return canvas.toDataURL("image/jpeg", quality);
}

export function PhotoUpload({ value, onChange, sampleUrl }: { value?: string; onChange: (dataUrl: string | undefined) => void; sampleUrl?: string }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [drag, setDrag] = useState(false);

  const handle = async (file?: File | null) => {
    if (!file) return;
    setError(null);
    setBusy(true);
    try {
      const err = await validateImageFile(file);
      if (err) return setError(err);
      onChange(await compress(file));
    } catch {
      setError("Could not read this image. Try another photo.");
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  };

  const useSample = async () => {
    if (!sampleUrl) return;
    setBusy(true);
    try {
      const blob = await (await fetch(sampleUrl)).blob();
      await handle(new File([blob], "sample-pothole.jpg", { type: blob.type || "image/jpeg" }));
    } finally {
      setBusy(false);
    }
  };

  if (value) {
    return (
      <div className="relative overflow-hidden rounded-xl border border-navy-100">
        <Image src={value} alt="Incident photo preview" width={640} height={400} unoptimized className="h-48 w-full object-cover" />
        <button type="button" onClick={() => onChange(undefined)} className="absolute right-2 top-2 rounded-lg bg-navy-900/80 p-1.5 text-white hover:bg-navy-900" aria-label="Remove photo">
          <X className="h-4 w-4" />
        </button>
        <p className="bg-navy-50 px-3 py-1.5 text-[11px] text-slate-500">Location metadata (EXIF/GPS) was removed from this photo.</p>
      </div>
    );
  }

  return (
    <div>
      <div
        onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => { e.preventDefault(); setDrag(false); void handle(e.dataTransfer.files?.[0]); }}
        className={cn("flex flex-col items-center justify-center rounded-xl border-2 border-dashed px-4 py-6 text-center transition", drag ? "border-brand-500 bg-brand-50" : "border-navy-200 bg-canvas")}
      >
        {busy ? <Loader2 className="h-6 w-6 animate-spin text-brand-600" /> : <ImagePlus className="h-6 w-6 text-navy-400" />}
        <p className="mt-2 text-sm font-medium text-navy-800">Drag a photo here, or</p>
        <div className="mt-2 flex flex-wrap justify-center gap-2">
          <button type="button" onClick={() => inputRef.current?.click()} className="rounded-lg bg-navy-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-navy-800">Choose photo</button>
          {sampleUrl && (
            <button type="button" onClick={useSample} className="rounded-lg border border-navy-200 bg-white px-3 py-1.5 text-xs font-semibold text-navy-700 hover:bg-navy-50">Use sample photo</button>
          )}
        </div>
        <p className="mt-2 text-[11px] text-slate-500">JPG, PNG or WebP · max 5 MB</p>
        <input ref={inputRef} type="file" accept="image/jpeg,image/png,image/webp" capture="environment" className="sr-only" onChange={(e) => handle(e.target.files?.[0])} aria-label="Upload incident photo" />
      </div>
      {error && <p className="mt-1.5 text-xs font-medium text-critical" role="alert">{error}</p>}
    </div>
  );
}
