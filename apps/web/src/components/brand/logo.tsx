import { cn } from "@/lib/utils";
import { HEN_PATH, HEN_VIEWBOX } from "./hen-path";

/** Nome completo do projeto de extensão, usado em todo o site. */
export const PROJECT_NAME =
  "Chocadeira Automatizada: Tecnologia Social no Fortalecimento da Avicultura Familiar no Semiárido";
export const PROJECT_SHORT = "Chocadeira Automatizada";
export const INSTITUTION = "IFSertãoPB";

/** Logotipo ChocaBeca completo (galinha sobre o nome), em vetor. */
export function BrandLogo({ className, priority = false }: { className?: string; priority?: boolean }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src="/brand/chocabeca.svg"
      alt="ChocaBeca"
      width={1863}
      height={1582}
      fetchPriority={priority ? "high" : undefined}
      className={cn("h-auto select-none", className ?? "w-40")}
      draggable={false}
    />
  );
}

/** Silhueta da galinha do logotipo, na cor do texto (currentColor). */
export function HenMark({ className }: { className?: string }) {
  return (
    <svg viewBox={HEN_VIEWBOX} aria-hidden className={cn("h-6 w-auto", className)}>
      <path d={HEN_PATH} fill="currentColor" fillRule="evenodd" />
    </svg>
  );
}

/**
 * Assinatura horizontal: logotipo + nome do projeto de extensão.
 * `inverted` para fundos verdes; `compact` mostra só a galinha e o nome da marca.
 */
export function Logo({ inverted = false, compact = false }: { inverted?: boolean; compact?: boolean }) {
  if (compact) {
    return (
      <span className={cn("flex items-center gap-2", inverted ? "text-white" : "text-brand-700")}>
        <HenMark className="h-6" />
        <span className="text-lg leading-none font-extrabold">ChocaBeca</span>
      </span>
    );
  }
  return (
    <span className="flex items-center gap-3">
      <BrandLogo className="w-16 shrink-0" />
      <span className="leading-tight">
        <span className={cn("block text-[0.95rem] font-bold", inverted ? "text-white" : "text-text")}>
          {PROJECT_SHORT}
        </span>
        <span className={cn("block text-xs", inverted ? "text-brand-100" : "text-text-muted")}>
          Projeto de extensão · {INSTITUTION}
        </span>
      </span>
    </span>
  );
}
