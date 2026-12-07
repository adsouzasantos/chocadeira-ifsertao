import type { ComponentType, SVGProps } from "react";
import { cn } from "@/lib/utils";
import { HEN_PATH, HEN_VIEWBOX } from "./hen-path";

/** Onda verde-clara usada no pé dos cartões e seções (estilo ChocaBeca). */
export function Wave({ className, tone = "leaf" }: { className?: string; tone?: "leaf" | "brand" | "cream" }) {
  const fills = {
    leaf: ["var(--color-leaf-100)", "var(--color-leaf-200)"],
    brand: ["var(--color-brand-400)", "var(--color-brand-600)"],
    cream: ["var(--color-cream-200)", "var(--color-cream-100)"],
  }[tone];
  return (
    <svg
      aria-hidden
      viewBox="0 0 400 60"
      preserveAspectRatio="none"
      className={cn("pointer-events-none absolute inset-x-0 bottom-0 h-12 w-full", className)}
    >
      <path d="M0 26 C80 4 150 6 230 22 S 350 40 400 18 V60 H0Z" fill={fills[0]} />
      <path d="M0 42 C90 24 170 30 250 40 S 360 50 400 34 V60 H0Z" fill={fills[1]} />
    </svg>
  );
}

/** Ícone dentro de um círculo verde, como na peça de divulgação. */
export function IconBadge({
  icon: Icon,
  className,
}: {
  icon: ComponentType<SVGProps<SVGSVGElement>>;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "flex shrink-0 items-center justify-center rounded-full bg-brand-600 text-white shadow-[0_0_0_5px_var(--color-leaf-100)]",
        className ?? "size-14",
      )}
    >
      <Icon aria-hidden className="size-7" />
    </span>
  );
}

/** Galinhas e folhas decorativas, discretas, para fundos verdes. */
export function FarmSilhouettes({ className }: { className?: string }) {
  const hens = [
    { x: "6%", w: 70, o: 0.1 },
    { x: "38%", w: 54, o: 0.08 },
    { x: "62%", w: 64, o: 0.1 },
    { x: "84%", w: 48, o: 0.08 },
  ];
  return (
    <div aria-hidden className={cn("pointer-events-none absolute inset-x-0 bottom-0 h-24 overflow-hidden", className)}>
      {hens.map((h) => (
        <svg
          key={h.x}
          viewBox={HEN_VIEWBOX}
          className="absolute bottom-3 h-auto text-white"
          style={{ left: h.x, width: h.w, opacity: h.o }}
        >
          <path d={HEN_PATH} fill="currentColor" fillRule="evenodd" />
        </svg>
      ))}
      <svg viewBox="0 0 400 40" preserveAspectRatio="none" className="absolute inset-x-0 bottom-0 h-6 w-full text-white/10">
        <path
          d="M0 40 V24 l6 -10 l4 10 l6 -14 l5 14 l7 -9 l3 9 l8 -12 l4 12 l6 -8 l5 8 l7 -13 l4 13 l6 -10 l5 10 l7 -12 l4 12 l6 -9 l5 9 l7 -14 l4 14 l6 -8 l5 8 l7 -11 l4 11 l6 -12 l5 12 l7 -9 l3 9 l8 -13 l4 13 l6 -10 l5 10 l7 -12 l4 12 l6 -8 l5 8 l7 -14 l4 14 l6 -9 l5 9 l7 -11 l4 11 l6 -12 l5 12 l7 -9 l3 9 l8 -13 l4 13 l6 -10 l5 10 l7 -12 l4 12 l6 -8 l5 8 l7 -13 l4 13 l6 -10 l5 10 l7 -11 l4 11 l6 -9 l6 9 V40Z"
          fill="currentColor"
        />
      </svg>
    </div>
  );
}

/** Folha estilizada, para cantos de seções. */
export function LeafSprig({ className }: { className?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 120 120" className={cn("pointer-events-none", className)}>
      <path d="M60 118 C64 80 60 50 40 18 C70 34 84 70 60 118Z" fill="var(--color-brand-400)" />
      <path d="M60 118 C50 92 30 74 6 66 C34 58 58 78 60 118Z" fill="var(--color-leaf-400)" />
      <path d="M62 116 C70 88 88 70 114 62 C96 92 80 104 62 116Z" fill="var(--color-brand-500)" />
    </svg>
  );
}
