export function BrandLogo({ compact = false }: { compact?: boolean }) {
  return (
    <span
      className={`relative block shrink-0 overflow-hidden ${compact ? "h-9 w-[68px]" : "h-12 w-[92px]"}`}
      aria-hidden="true"
    >
      {/* Preserve the supplied logo unchanged; this viewport removes its large white canvas. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/papercut-logo.png"
        alt=""
        className={`absolute left-0 max-w-none ${compact ? "top-[-17px] w-[72px]" : "top-[-23px] w-[98px]"}`}
      />
    </span>
  );
}
