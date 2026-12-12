interface AnnouncementBarProps {
  enabled: boolean;
  text: string;
}

export function AnnouncementBar({ enabled, text }: AnnouncementBarProps) {
  if (!enabled || !text.trim()) return null;

  return (
    <div
      className="w-full bg-[#003B24] text-[#FFFFFF] border-b border-[#008A2E]/40 overflow-hidden"
      role="region"
      aria-label="Store announcement"
    >
      <div className="gb-marquee-wrapper py-2 whitespace-nowrap overflow-hidden">
        <div className="gb-marquee-track text-xs sm:text-sm font-medium tracking-wide">
          <span className="inline-flex items-center gap-12 px-8">
            <span className="text-[#FFD43B]">★</span>
            <span>{text}</span>
            <span className="text-[#FFD43B]">★</span>
            <span>{text}</span>
            <span className="text-[#FFD43B]">★</span>
            <span>{text}</span>
          </span>
          <span className="inline-flex items-center gap-12 px-8" aria-hidden="true">
            <span className="text-[#FFD43B]">★</span>
            <span>{text}</span>
            <span className="text-[#FFD43B]">★</span>
            <span>{text}</span>
            <span className="text-[#FFD43B]">★</span>
            <span>{text}</span>
          </span>
        </div>
      </div>
    </div>
  );
}
