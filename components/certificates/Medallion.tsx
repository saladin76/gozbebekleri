import { LOGO_SQUARES, DOC } from "./sheet-style";

/**
 * The seal.
 *
 * A certificate needs one mark that says "this was issued", and a gold foil
 * rosette is the other institution's answer. Ours is drawn from the logo: the
 * six squares set as six petals around a ring, which is the logo's own
 * geometry at a different scale.
 *
 * Inline SVG with no gradients or filters, because the PDF renderer
 * composites those unpredictably and the seal must print at any size on a
 * black-and-white office printer — hence the ring and the ticks carry the
 * shape even when the colour goes grey.
 */
export default function Medallion({ size = 96, label }: { size?: number; label?: string }) {
  const r = 50;
  const petals = LOGO_SQUARES.map((colour, index) => {
    const angle = (index / LOGO_SQUARES.length) * Math.PI * 2 - Math.PI / 2;
    return { colour, x: 60 + Math.cos(angle) * 34, y: 60 + Math.sin(angle) * 34, rotate: (index / LOGO_SQUARES.length) * 360 };
  });
  return (
    <svg viewBox="0 0 120 120" width={size} height={size} role={label ? "img" : "presentation"} aria-label={label} aria-hidden={label ? undefined : true}>
      <circle cx="60" cy="60" r={r} fill="none" stroke={DOC.blue} strokeWidth="2.5" />
      <circle cx="60" cy="60" r={r - 6} fill="none" stroke={DOC.blue} strokeWidth="0.8" />
      {/* Twenty-four ticks between the rings: the engraved edge of a seal, and
          the part that still reads when the colour does not print. */}
      {Array.from({ length: 24 }, (_, index) => {
        const angle = (index / 24) * Math.PI * 2;
        const inner = r - 5.2, outer = r - 1.4;
        return (
          <line
            key={index}
            x1={60 + Math.cos(angle) * inner}
            y1={60 + Math.sin(angle) * inner}
            x2={60 + Math.cos(angle) * outer}
            y2={60 + Math.sin(angle) * outer}
            stroke={DOC.blue}
            strokeWidth="1.1"
          />
        );
      })}
      {petals.map((petal) => (
        <rect
          key={petal.colour}
          x={petal.x - 7}
          y={petal.y - 7}
          width="14"
          height="14"
          rx="2.4"
          fill={petal.colour}
          transform={`rotate(${petal.rotate} ${petal.x} ${petal.y})`}
        />
      ))}
      <circle cx="60" cy="60" r="12" fill={DOC.blue} />
    </svg>
  );
}
