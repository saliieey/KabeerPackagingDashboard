import kabeerMark from "../assets/kabeer-mark.png";

export function KLogo({ size = 56 }: { size?: number }) {
  return (
    <div
      className="flex shrink-0 items-center justify-center rounded-xl border-2 border-white/40 bg-white p-1.5 shadow-[0_3px_10px_rgba(0,0,0,0.22)]"
      style={{ width: size, height: size }}
    >
      <img
        src={kabeerMark}
        alt="Kabeer Packaging SPC Logo"
        className="h-full w-full select-none object-contain"
        draggable={false}
      />
    </div>
  );
}
