import { Loader2, Trash2, Upload } from 'lucide-react';
import { useState, type ChangeEvent, type ClipboardEvent } from 'react';
import { ResilientImage } from '../ResilientImage.tsx';

interface ImageUploadFieldProps {
  label: string;
  value: string;
  onChange: (url: string) => void;
  token: string;
  placeholder?: string;
}

async function compressImageIfNeeded(file: File): Promise<File> {
  // Preserve GIFs and small files as-is
  if (file.type === 'image/gif' || file.size <= 550 * 1024) {
    return file;
  }

  return new Promise((resolve) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      const maxDim = 1600;
      let { width, height } = img;
      if (width > maxDim || height > maxDim) {
        if (width >= height) {
          height = Math.round((height * maxDim) / width);
          width = maxDim;
        } else {
          width = Math.round((width * maxDim) / height);
          height = maxDim;
        }
      }

      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(file);
        return;
      }
      ctx.drawImage(img, 0, 0, width, height);

      const outputMime =
        file.type === 'image/png' && file.size < 1.5 * 1024 * 1024
          ? 'image/png'
          : 'image/webp';
      canvas.toBlob(
        (blob) => {
          if (!blob || blob.size >= file.size) {
            resolve(file);
            return;
          }
          const ext = outputMime === 'image/png' ? 'png' : 'webp';
          const baseName = file.name.replace(/\.[^.]+$/, '') || 'upload';
          resolve(new File([blob], `${baseName}.${ext}`, { type: outputMime }));
        },
        outputMime,
        0.84
      );
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(file);
    };
    img.src = objectUrl;
  });
}

async function verifyImageDecodes(file: File): Promise<boolean> {
  return new Promise((resolve) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const valid = img.naturalWidth > 0 && img.naturalHeight > 0;
      URL.revokeObjectURL(objectUrl);
      resolve(valid);
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(false);
    };
    img.src = objectUrl;
  });
}

export function ImageUploadField({
  label,
  value,
  onChange,
  token,
  placeholder = '/api/media/... or https://...',
}: ImageUploadFieldProps) {
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');

  const uploadFile = async (rawFile: File) => {
    setError('');
    setUploading(true);

    try {
      const isDecodable = await verifyImageDecodes(rawFile);
      if (!isDecodable) {
        setError(
          'This file is not a valid image (it may be corrupted or an HTML webpage saved as .png). Please choose a real PNG, JPG, GIF, or WebP image.'
        );
        return;
      }

      const preparedFile = await compressImageIfNeeded(rawFile);
      if (preparedFile.size > 4 * 1024 * 1024) {
        setError('Image is too large (max 4 MB after compression). Please choose a smaller image.');
        return;
      }

      const formData = new FormData();
      formData.append('image', preparedFile);
      const res = await fetch('/api/admin/upload', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
        },
        body: formData,
      });

      const contentType = res.headers.get('content-type') || '';
      const data = contentType.includes('application/json')
        ? await res.json()
        : { error: res.status === 413 ? 'Image is too large for upload (max 4 MB).' : await res.text() };

      if (!res.ok) {
        setError(data?.error || 'Upload failed.');
        return;
      }
      onChange(data.url);
    } catch {
      setError('Upload failed due to network error.');
    } finally {
      setUploading(false);
    }
  };

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const rawFile = e.target.files?.[0];
    if (!rawFile) return;
    await uploadFile(rawFile);
    e.target.value = '';
  };

  const handlePaste = async (e: ClipboardEvent<HTMLInputElement>) => {
    const items = Array.from(e.clipboardData?.items || []);
    const imageItem = items.find((item) => item.type.startsWith('image/'));
    if (!imageItem) return;
    const file = imageItem.getAsFile();
    if (!file) return;
    e.preventDefault();
    await uploadFile(file);
  };

  return (
    <div className="space-y-2">
      {label ? (
        <label className="block text-xs font-semibold text-[#003B24]">
          {label}
        </label>
      ) : null}

      <div className="flex flex-col sm:flex-row gap-2">
        <input
          type="text"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onPaste={handlePaste}
          placeholder={`${placeholder} (or paste image)`}
          className="flex-1 h-10 px-3 rounded-lg border border-[#003B24]/20 text-sm focus:border-[#008A2E] focus:outline-none"
        />

        <label className="inline-flex items-center justify-center gap-2 h-10 px-4 rounded-lg bg-[#EAF7E8] text-[#003B24] hover:bg-[#d5efd1] text-xs font-semibold cursor-pointer shrink-0 transition-colors">
          {uploading ? (
            <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
          ) : (
            <Upload className="w-4 h-4 text-[#008A2E]" aria-hidden="true" />
          )}
          <span>{uploading ? 'Uploading...' : 'Upload Image'}</span>
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp,image/gif"
            onChange={handleFileChange}
            className="sr-only"
            disabled={uploading}
          />
        </label>

        {value ? (
          <button
            type="button"
            onClick={() => onChange('')}
            title="Clear image"
            className="inline-flex items-center justify-center gap-1.5 h-10 px-3 rounded-lg bg-red-50 text-red-700 hover:bg-red-100 text-xs font-semibold shrink-0 cursor-pointer transition-colors"
          >
            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Clear</span>
          </button>
        ) : null}
      </div>

      {error ? <p className="text-xs text-red-700">{error}</p> : null}

      {value ? (
        <div className="w-36 h-24 rounded-lg overflow-hidden border border-[#003B24]/15 bg-[#EAF7E8]/35">
          <ResilientImage
            src={value}
            alt={label || 'Uploaded preview'}
            className="w-full h-full object-cover"
          />
        </div>
      ) : null}
    </div>
  );
}
