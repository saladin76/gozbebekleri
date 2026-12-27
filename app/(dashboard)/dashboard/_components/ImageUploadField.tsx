"use client";

import { useState } from "react";
import axios from "axios";
import { toast } from "react-hot-toast";
import { Loader2, Upload, X } from "lucide-react";
import { errorMessage } from "@/lib/dashboard/client-error-message";
import { formatBytes, validateImageFile } from "@/lib/uploads/image-file-rules";
import { compressImage } from "@/lib/uploads/compress-image";
import { dt } from "@/lib/dashboard/i18n";

/**
 * The image field the content forms share: preview with a remove button when
 * set, an upload control when not. Uploads go through `/api/upload`, whose
 * limits `validateImageFile` mirrors so a bad file is refused before the round
 * trip.
 *
 * A photograph is shrunk in the browser first (`compressImage`): the platform
 * carries about 4.5 MB in a request body and a phone photo is routinely more
 * than that, which is why uploads here were failing with nothing but the
 * generic message — the refusal came from the platform, not from the route,
 * so there was no server explanation to show.
 *
 * With `multiple`, the field takes a set of files and uploads them one after
 * another, reporting each URL as it lands. Sequentially rather than at once:
 * the uploads share one Cloudinary account and one function concurrency, and
 * a dozen parallel requests fail more often than they finish sooner.
 */
export function ImageUploadField({
  label,
  value,
  onChange,
  onUploadingChange,
  required,
  /** Tailwind size classes for the preview, e.g. "w-40 h-24". */
  previewClass = "w-40 h-40",
  /** Accept a set of files and upload them one after another. */
  multiple = false,
}: {
  label: string;
  value: string;
  onChange: (url: string) => void;
  onUploadingChange?: (uploading: boolean) => void;
  required?: boolean;
  previewClass?: string;
  multiple?: boolean;
}) {
  const [uploading, setUploading] = useState(false);

  const [progress, setProgress] = useState("");

  const uploadOne = async (chosen: File): Promise<boolean> => {
    const { file, originalBytes } = await compressImage(chosen);
    const rejection = validateImageFile(file);
    if (rejection) {
      // When the file was shrunk and is still too big, say both sizes: the
      // admin is otherwise told a 9 MB photo is 4 MB.
      toast.error(originalBytes ? `${rejection} (${formatBytes(originalBytes)} ← ${formatBytes(file.size)})` : rejection);
      return false;
    }
    const fd = new FormData();
    fd.append("file", file);
    const res = await axios.post("/api/upload", fd);
    onChange(res.data.url);
    return true;
  };

  const upload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const chosen = Array.from(e.target.files ?? []);
    e.target.value = "";
    if (!chosen.length) return;

    setUploading(true);
    onUploadingChange?.(true);
    let done = 0;
    try {
      for (const [index, item] of chosen.entries()) {
        if (chosen.length > 1) setProgress(dt("{0} من {1}", [index + 1, chosen.length]));
        try {
          if (await uploadOne(item)) done += 1;
        } catch (err) {
          toast.error(errorMessage(err, dt("تعذّر رفع الصورة")));
          // One bad file does not cancel the rest of the selection.
        }
      }
      if (chosen.length > 1 && done) toast.success(dt("رُفعت {0} من {1}", [done, chosen.length]));
    } finally {
      setUploading(false);
      onUploadingChange?.(false);
      setProgress("");
    }
  };

  return (
    <div className="space-y-1.5">
      <span className="text-xs font-semibold text-slate-600">
        {label}
        {required ? " *" : ""}
      </span>
      {value && !multiple ? (
        <div className={`relative ${previewClass.split(" ")[0]}`}>
          {/* Sources include Drive thumbnails and YouTube stills, which
              next/image would need configured hosts for. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={value}
            alt=""
            className={`${previewClass} object-cover rounded-lg border`}
          />
          <button
            type="button"
            onClick={() => onChange("")}
            className="absolute top-1 start-1 p-1 bg-red-500 text-white rounded"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      ) : (
        <label className="flex items-center gap-2 w-fit px-3 py-2 border rounded-lg cursor-pointer hover:bg-slate-50">
          {uploading ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <Upload className="w-4 h-4" />
          )}
          <span className="text-sm">{progress || dt(multiple ? "رفع صور" : "رفع صورة")}</span>
          <input
            type="file"
            accept="image/*"
            multiple={multiple}
            className="hidden"
            disabled={uploading}
            onChange={upload}
          />
        </label>
      )}
    </div>
  );
}
