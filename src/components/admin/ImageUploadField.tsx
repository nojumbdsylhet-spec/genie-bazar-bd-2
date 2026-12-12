import { Loader2, Upload } from 'lucide-react';
import { useState, type ChangeEvent } from 'react';
import { ResilientImage } from '../ResilientImage.tsx';

interface ImageUploadFieldProps {
  label: string;
  value: string;
  onChange: (url: string) => void;
  token: string;
  placeholder?: string;
}

export function ImageUploadField({
  label,
  value,
  onChange,
  token,
  placeholder = '/uploads/... or https://...',
}: ImageUploadFieldProps) {
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    setUploading(true);

    try {
      const formData = new FormData();
      formData.append('image', file);
      const res = await fetch('/api/admin/upload', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
        },
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Upload failed.');
        return;
      }
      onChange(data.url);
    } catch {
      setError('Upload failed due to network error.');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  return (
    <div className="space-y-2">
      <label className="block text-xs font-semibold text-[#003B24]">
        {label}
      </label>

      <div className="flex flex-col sm:flex-row gap-2">
        <input
          type="text"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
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
      </div>

      {error ? <p className="text-xs text-red-700">{error}</p> : null}

      {value ? (
        <div className="w-36 h-24 rounded-lg overflow-hidden border border-[#003B24]/15 bg-[#EAF7E8]/35">
          <ResilientImage
            src={value}
            alt={label}
            className="w-full h-full object-cover"
          />
        </div>
      ) : null}
    </div>
  );
}
