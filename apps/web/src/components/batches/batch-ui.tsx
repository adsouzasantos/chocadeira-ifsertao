import {
  Bird,
  BellRing,
  DoorClosed,
  Droplets,
  Egg,
  Flashlight,
  NotebookPen,
  RotateCw,
  Snowflake,
  Sparkles,
  Thermometer,
  type LucideIcon,
} from "lucide-react";
import {
  PHASE_LABEL,
  phaseOf,
  type Phase,
  type Species,
  type TaskIcon,
} from "@chocadeira/shared";
import { cn } from "@/lib/utils";

export const TASK_ICONS: Record<TaskIcon, LucideIcon> = {
  ovo: Egg,
  rolagem: RotateCw,
  termometro: Thermometer,
  gota: Droplets,
  lanterna: Flashlight,
  porta: DoorClosed,
  filhote: Bird,
  limpeza: Sparkles,
  resfriar: Snowflake,
  alarme: BellRing,
  anotar: NotebookPen,
};

export function TaskIconView({ icon, className }: { icon: TaskIcon; className?: string }) {
  const Icon = TASK_ICONS[icon];
  return <Icon aria-hidden className={className ?? "size-4"} />;
}

const PHASE_STYLE: Record<Phase, string> = {
  antes: "bg-cream-200 text-ink-700 border-cream-400",
  entrada: "bg-leaf-100 text-brand-800 border-leaf-300",
  incubacao: "bg-brand-50 text-brand-800 border-brand-200",
  nascimento: "bg-warning-50 text-warning-700 border-warning-100",
  encerramento: "bg-cream-200 text-ink-700 border-cream-400",
};

export function PhaseBadge({ species, day }: { species: Species; day: number }) {
  const phase = phaseOf(species, day);
  return (
    <span className={cn("inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-semibold", PHASE_STYLE[phase])}>
      {PHASE_LABEL[phase]}
    </span>
  );
}

/** Barra do dia 0 ao nascimento, com a marca da parada da rolagem. */
export function IncubationProgress({ species, day, className }: { species: Species; day: number; className?: string }) {
  const pct = Math.min(100, Math.max(0, (day / species.days) * 100));
  const lock = (species.lockdownDay / species.days) * 100;
  return (
    <div className={cn("relative", className)}>
      <div
        className="h-3 overflow-hidden rounded-full bg-cream-200"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={species.days}
        aria-valuenow={Math.max(0, Math.min(day, species.days))}
        aria-label={`Dia ${Math.max(0, day)} de ${species.days}`}
      >
        <div
          className="h-full rounded-full transition-[width] duration-500"
          style={{
            width: `${pct}%`,
            background: "linear-gradient(90deg, #8cc867, #018d3e 70%, #f4a10b)",
            backgroundSize: `${pct > 0 ? 10000 / pct : 100}% 100%`,
          }}
        />
      </div>
      <span
        aria-hidden
        className="absolute top-[-3px] h-[18px] w-0.5 rounded bg-warning-500"
        style={{ left: `${lock}%` }}
        title={`Dia ${species.lockdownDay}: parar a rolagem`}
      />
    </div>
  );
}

export function dayCountText(species: Species, day: number) {
  if (day < 0) return `Começa em ${-day} ${-day === 1 ? "dia" : "dias"}`;
  if (day === 0) return "Dia 0: entrada dos ovos";
  return `Dia ${day} de ${species.days}`;
}

export function daysLeftText(species: Species, day: number) {
  const left = species.days - day;
  if (left > 1) return `Faltam ${left} dias para o nascimento`;
  if (left === 1) return "Falta 1 dia para o nascimento";
  if (left === 0) return "Hoje é o dia previsto do nascimento";
  if (day <= species.hatchWindow[1]) return "Ainda podem nascer: acompanhe";
  return "O prazo de nascimento terminou";
}
