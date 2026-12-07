import type { ReactNode, SVGProps } from "react";

/**
 * Hand-drawn food illustrations on a 48px grid, in the theme's line style: a 1.5 stroke in the
 * text colour, card-coloured fills, and one accent from the chart palette per dish.
 */

const GREEN = "var(--chart-1)";
const ORANGE = "var(--chart-3)";
const BROWN = "var(--chart-5)";
const BLUE = "var(--chart-2)";
const RED = "var(--destructive)";
const CARD = "var(--card)";

/** A bowl seen from the side, used by several soups. */
const Bowl = ({ y = 22, children }: { y?: number; children?: ReactNode }) => (
  <>
    <path d={`M7 ${y}h34c0 9-7 15-17 15S7 ${y + 9} 7 ${y}z`} fill={CARD} />
    {children}
    <path d={`M18 ${y + 15}h12`} />
  </>
);

const Steam = () => <path d="M18 15c-1.5-1.5 1.5-3 0-4.5M24 14c-1.5-1.5 1.5-3 0-4.5M30 15c-1.5-1.5 1.5-3 0-4.5" opacity="0.55" />;

const Grains = ({ points }: { points: [number, number][] }) => (
  <>
    {points.map(([x, y]) => (
      <path key={`${x}-${y}`} d={`M${x} ${y}h1.2`} strokeWidth="1.2" />
    ))}
  </>
);

const DRAWINGS: Record<string, ReactNode> = {
  "nasi-campur": (
    <>
      <circle cx="24" cy="24" r="19" fill={CARD} />
      <circle cx="24" cy="24" r="14.5" opacity="0.3" />
      <path d="M12 28a7.5 7.5 0 0 1 15 0z" fill={CARD} />
      <Grains points={[[15, 25.5], [18.5, 23.5], [21.5, 25.5], [18, 27]]} />
      <path d="M25 16c3.5-3.5 9-2.5 10 1-3.5 3.5-8 3.5-10-1z" fill={GREEN} fillOpacity="0.55" />
      <path d="M26.5 16.5l7 0.5" opacity="0.5" />
      <ellipse cx="31.5" cy="29" rx="4.8" ry="3.6" transform="rotate(-20 31.5 29)" fill={ORANGE} fillOpacity="0.6" />
      <path d="M14 18.5c1.5-2 4-2 5 0" stroke={GREEN} />
    </>
  ),
  "ikan-bakar": (
    <>
      <path d="M6 23c6-7.5 17-9 25-2.5v4.5C23 31.5 12 30.5 6 23z" fill={CARD} />
      <path d="M31 20.5l8.5-6-2.5 8.5 2.5 8.5-8.5-6.5" fill={CARD} />
      <circle cx="11" cy="22.3" r="1" fill="currentColor" stroke="none" />
      <path d="M16 18.5l-3 9M21 17.5l-3 11M26 18.5l-3 10" stroke={BROWN} strokeWidth="1.8" />
      <path d="M8 37c4-3.5 10-3.5 13 0-4 3.5-10 3.5-13 0z" fill={GREEN} fillOpacity="0.55" />
      <path d="M28 35.5a5.5 5.5 0 0 0 11 0z" fill={GREEN} fillOpacity="0.3" />
      <path d="M33.5 35.5v4" opacity="0.5" />
    </>
  ),
  "sup-ayam": (
    <>
      <Steam />
      <Bowl>
        <path d="M9 22c5 2.5 25 2.5 30 0" />
        <circle cx="18" cy="25" r="2" fill={ORANGE} fillOpacity="0.7" />
        <circle cx="27" cy="26" r="2.3" fill={ORANGE} fillOpacity="0.7" />
        <path d="M22.5 24.5l2-1M31 24l1.5-1" stroke={GREEN} strokeWidth="1.8" />
      </Bowl>
    </>
  ),
  "telur-separuh-masak": (
    <>
      <path d="M6 21a6.5 6.5 0 0 1 13 0v16H6z" fill={CARD} />
      <path d="M8.5 22a4 4 0 0 1 8 0v12.5h-8z" fill={GREEN} fillOpacity="0.3" stroke="none" />
      <path d="M22 26h20c0 6-4.5 10-10 10s-10-4-10-10z" fill={CARD} />
      <ellipse cx="32" cy="26" rx="7" ry="2.4" fill={CARD} />
      <circle cx="30.5" cy="26" r="1.9" fill={ORANGE} stroke="none" />
      <circle cx="34.5" cy="26.3" r="1.5" fill={ORANGE} fillOpacity="0.8" stroke="none" />
      <path d="M36 19c0-2 2-3 2-5" opacity="0.5" />
    </>
  ),
  oats: (
    <>
      <path d="M33 21l8-10" />
      <ellipse cx="42" cy="10" rx="2" ry="3" transform="rotate(40 42 10)" fill={CARD} />
      <Bowl y={23}>
        <ellipse cx="24" cy="23" rx="17" ry="3.5" fill={CARD} />
        {[16, 22.5, 29].map((x) => (
          <g key={x}>
            <circle cx={x} cy="23" r="2.6" fill={ORANGE} fillOpacity="0.35" />
            <circle cx={x} cy="23" r="0.5" fill="currentColor" stroke="none" />
          </g>
        ))}
      </Bowl>
    </>
  ),
  tosai: (
    <>
      <path d="M5 32L37 12l4.5 4.5L12 37.5z" fill={ORANGE} fillOpacity="0.2" />
      <path d="M11 30l24-15M15.5 33.5l22.5-14.5" opacity="0.35" />
      <path d="M29 31h13c0 4-2.9 6.5-6.5 6.5S29 35 29 31z" fill={CARD} />
      <ellipse cx="35.5" cy="31" rx="6.5" ry="1.6" fill={ORANGE} fillOpacity="0.75" />
    </>
  ),
  "yong-tau-foo": (
    <>
      <path d="M30 4l-6 19M36.5 5.5L27.5 23" />
      <Bowl>
        <path d="M9 22c5 2.5 25 2.5 30 0" />
        <rect x="13" y="22" width="6" height="4.5" fill={CARD} transform="rotate(-8 16 24)" />
        <circle cx="25" cy="25" r="2.4" fill={ORANGE} fillOpacity="0.45" />
        <path d="M30 24c2-2 5-2 6 0-2 2-5 2-6 0z" fill={GREEN} fillOpacity="0.6" />
      </Bowl>
    </>
  ),
  "chicken-rice": (
    <>
      <circle cx="24" cy="24" r="19" fill={CARD} />
      <circle cx="24" cy="24" r="14.5" opacity="0.3" />
      <circle cx="17" cy="24" r="7" fill={CARD} />
      <Grains points={[[14, 22], [17, 20.5], [19, 24], [15, 26], [18.5, 27.5]]} />
      <path d="M25.5 17h9.5l-1 3.6h-8.5zM25.5 22h9.5l-1 3.6h-8.5zM25.5 27h9l-1 3.6h-8z" fill={ORANGE} fillOpacity="0.35" />
      <circle cx="30" cy="35.5" r="2" fill={GREEN} fillOpacity="0.5" />
      <circle cx="34.5" cy="34" r="2" fill={GREEN} fillOpacity="0.5" />
    </>
  ),
  "nasi-lemak": (
    <>
      <path d="M24 4l20 20-20 20L4 24z" fill={GREEN} fillOpacity="0.28" stroke={GREEN} />
      <path d="M24 4v40" stroke={GREEN} opacity="0.4" />
      <path d="M13 26.5a8 8 0 0 1 16 0z" fill={CARD} />
      <Grains points={[[16, 24], [19.5, 22], [23, 24.5], [19, 25.5]]} />
      <path d="M21 31c2.5-3 9-3 10 0-1 3.5-8 4-10 0z" fill={RED} fillOpacity="0.75" />
      <ellipse cx="31" cy="21.5" rx="4.2" ry="3.2" fill={CARD} />
      <circle cx="31" cy="21.5" r="1.6" fill={ORANGE} stroke="none" />
      <path d="M15 31h1.5M17.5 33h1.5" stroke={BROWN} strokeWidth="1.8" />
    </>
  ),
  "roti-canai": (
    <>
      <circle cx="19" cy="23" r="14" fill={ORANGE} fillOpacity="0.16" />
      <path d="M19 23m-3 0a3 3 0 1 1 3 3 6 6 0 1 1 6-6 9 9 0 1 1-9-9 11 11 0 0 1 3 .4" opacity="0.65" />
      <circle cx="36" cy="34" r="7" fill={CARD} />
      <circle cx="36" cy="34" r="4.8" fill={ORANGE} fillOpacity="0.65" stroke="none" />
    </>
  ),
  "mee-sup": (
    <>
      <path d="M15 4l15 3M15 8l15-.5" />
      <path d="M20 22c0-4 2-4 2-7.5s1.5-4 1.5-6.5M24 22c0-4 2-4 2-7.5s1-4 1-6" />
      <Bowl>
        <path d="M9 22c5 2.5 25 2.5 30 0" />
        <ellipse cx="31" cy="24.5" rx="3.5" ry="2" fill={CARD} />
        <circle cx="31" cy="24.5" r="1.1" fill={ORANGE} stroke="none" />
        <path d="M14 24.5l1.5-1M18 25.5l1.5-1" stroke={GREEN} strokeWidth="1.8" />
      </Bowl>
    </>
  ),
  "economy-bee-hoon": (
    <>
      <Steam />
      <Bowl>
        <path d="M9 22c5 2.5 25 2.5 30 0" />
        <path d="M12 25c4 1 8-1 12 0s8 1 12 0" opacity="0.4" />
        <ellipse cx="19" cy="24.5" rx="3.6" ry="1.8" fill={CARD} />
        <ellipse cx="28" cy="25" rx="3.6" ry="1.8" fill={CARD} />
        <path d="M33 23.5h1M23.5 26.5h1" stroke={GREEN} strokeWidth="2" />
      </Bowl>
    </>
  ),
  "rojak-buah": (
    <>
      <path d="M6 18a18 18 0 0 0 36 0z" fill={RED} fillOpacity="0.45" stroke="none" />
      <path d="M6 18a18 18 0 0 0 36 0" stroke={GREEN} strokeWidth="3" />
      <path d="M6 18h36" />
      {[[16, 23], [22, 27], [28, 24], [33, 21], [20, 21]].map(([x, y]) => (
        <ellipse key={x} cx={x} cy={y} rx="0.9" ry="1.4" fill="currentColor" stroke="none" />
      ))}
    </>
  ),
  kacang: (
    <>
      {[
        { x: 0, y: 0, r: -30 },
        { x: 13, y: 6, r: 20 },
      ].map(({ x, y, r }) => (
        <g key={x} transform={`translate(${x} ${y}) rotate(${r} 16 22)`}>
          <path d="M16 9c5 0 6.5 4.5 5 8-1 2-1 3 0 5 2 4-.5 10-5 10s-7-6-5-10c1-2 1-3 0-5-1.5-3.5 0-8 5-8z" fill={ORANGE} fillOpacity="0.3" />
          <path d="M14 14h1M17 17h1M14 26h1M17 28h1" opacity="0.5" />
        </g>
      ))}
    </>
  ),
  "tauhu-bakar": (
    <>
      <path d="M8 20l13-6 14 6-13 6z" fill={CARD} />
      <path d="M8 20v12l14 6V26z" fill={ORANGE} fillOpacity="0.25" />
      <path d="M22 26v12l13-6V20z" fill={ORANGE} fillOpacity="0.45" />
      <path d="M14 19l8-3.5M18 21l8-3.5" stroke={BROWN} strokeWidth="1.8" />
      <path d="M37 26l5-10M40 29l5-10" stroke={GREEN} strokeWidth="2.2" />
    </>
  ),
  "dim-sum-steamed": (
    <>
      <path d="M7 24v8c0 3 7.6 5 17 5s17-2 17-5v-8" fill={CARD} />
      <path d="M7 28c0 3 7.6 5 17 5s17-2 17-5" opacity="0.35" />
      <ellipse cx="24" cy="24" rx="17" ry="5" fill={CARD} />
      <path d="M12.5 23.5c0-6 9-6 9 0z" fill={CARD} />
      <path d="M15 19.5l2 2.5 2-2.5" opacity="0.5" />
      <path d="M25 23.5c0-6.5 10-6.5 10 0z" fill={ORANGE} fillOpacity="0.25" />
      <circle cx="30" cy="18.5" r="1" fill={ORANGE} stroke="none" />
    </>
  ),
  kurma: (
    <>
      <path d="M29 12h11l-1.6 25h-7.8z" fill={CARD} />
      <path d="M29.8 21h9.4l-1 16h-7.4z" fill={BLUE} fillOpacity="0.3" stroke="none" />
      <path d="M29.8 21h9.4" stroke={BLUE} />
      <ellipse cx="14" cy="29" rx="4.2" ry="7.5" transform="rotate(-25 14 29)" fill={BROWN} fillOpacity="0.75" />
      <ellipse cx="22" cy="32" rx="4" ry="7" transform="rotate(20 22 32)" fill={BROWN} fillOpacity="0.55" />
      <path d="M11 23c1 2 2 3 4 4" opacity="0.4" />
    </>
  ),
  "bubur-lambuk": (
    <>
      <path d="M31 20l9-12" />
      <ellipse cx="40.5" cy="7" rx="2" ry="3" transform="rotate(37 40.5 7)" fill={CARD} />
      <Steam />
      <Bowl>
        <ellipse cx="24" cy="22" rx="17" ry="3.2" fill={BROWN} fillOpacity="0.25" />
        {[[15, 22], [20, 23], [27, 21.5], [31, 23], [24, 23.5]].map(([x, y]) => (
          <circle key={x} cx={x} cy={y} r="0.8" fill={x % 2 ? GREEN : ORANGE} stroke="none" />
        ))}
      </Bowl>
    </>
  ),
  murtabak: (
    <>
      <path d="M7 14l26-3 4 22-26 4z" fill={ORANGE} fillOpacity="0.22" />
      <path d="M20 12.5l3 22.5M8.5 25l27-4" opacity="0.55" />
      <path d="M33 33h11c0 4-2.5 6-5.5 6S33 37 33 33z" fill={CARD} />
      <path d="M35.5 33.5c1 1 2 1 3 0M38.5 35c1 1 2 1 3 0" stroke={RED} />
    </>
  ),
};

/** Plate, fork and spoon: used for anything without its own drawing. */
const FALLBACK = (
  <>
    <circle cx="24" cy="24" r="15" fill={CARD} />
    <circle cx="24" cy="24" r="10" opacity="0.3" />
    <path d="M5 10v8a3 3 0 0 0 6 0v-8M8 10v28" />
    <path d="M42 38V10c-3 1-4.5 5-4.5 10s1.5 6 4.5 6" />
  </>
);

export function FoodIcon({ id, size = 48, ...rest }: SVGProps<SVGSVGElement> & { id: string; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...rest}
    >
      {DRAWINGS[id] ?? FALLBACK}
    </svg>
  );
}
