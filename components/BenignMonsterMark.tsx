export function BenignMonsterMark({
  className = '',
  size = 9,
}: {
  className?: string;
  size?: number;
}) {
  const width = Math.round(size * (666 / 596));
  return (
    <span
      title="Benign Monster"
      dir="ltr"
      className={`inline-flex items-center gap-[3.5px] text-[7.5px] font-normal leading-none tracking-[0.01em] opacity-30 select-none ${className}`}
    >
      <span
        aria-hidden="true"
        style={{
          width: `${width}px`,
          height: `${size}px`,
          backgroundColor: 'currentColor',
          WebkitMask: "url('/benign-monster-octopus.png') center / contain no-repeat",
          mask: "url('/benign-monster-octopus.png') center / contain no-repeat",
        }}
        className="inline-block shrink-0"
      />
      <span>Made by Morad</span>
    </span>
  );
}
