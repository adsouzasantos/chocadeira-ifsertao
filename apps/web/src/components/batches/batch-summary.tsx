import { CalendarDays, Egg, Plus } from "lucide-react";
import Link from "next/link";
import {
  EMBRYO_STAGES,
  embryoProgress,
  embryoStageIndex,
  formatDayMonth,
  getSpecies,
  hatchRate,
  incubationDay,
  tasksForDay,
  todayISO,
  addDaysISO,
} from "@chocadeira/shared";
import { EggScene } from "@/components/batches/egg-scene";
import { IncubationProgress, PhaseBadge, TaskIconView, dayCountText, daysLeftText } from "@/components/batches/batch-ui";
import { ButtonLink } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import type { Batch } from "@/lib/types";

/** Cartão da ninhada na página da chocadeira. */
export function BatchSummaryCard({
  incubatorId,
  batch,
  past,
  canEdit,
}: {
  incubatorId: string;
  batch: Batch | null;
  past: Batch[];
  canEdit: boolean;
}) {
  if (!batch) {
    return (
      <Card className="mt-6">
        <CardHeader icon={<Egg aria-hidden className="size-5" />} title="Ninhada" />
        <CardBody className="flex flex-col items-center gap-4 text-center sm:flex-row sm:text-left">
          <EggScene progress={0} className="h-28 w-24 shrink-0" />
          <div className="flex-1">
            <p className="font-bold text-text">Nenhuma ninhada em andamento</p>
            <p className="mt-0.5 text-sm text-text-muted">
              Informe a espécie e o dia em que os ovos entraram. O site mostra o ovo dia a dia, o que fazer em cada dia e, no
              fim, a taxa de nascimento.
            </p>
            {past.length > 0 && <PastList past={past} />}
          </div>
          {canEdit && (
            <ButtonLink href={`/chocadeiras/${incubatorId}/ninhada/nova`}>
              <Plus aria-hidden className="size-5" />
              Iniciar ninhada
            </ButtonLink>
          )}
        </CardBody>
      </Card>
    );
  }

  const sp = getSpecies(batch.species);
  const day = incubationDay(batch.started_on, todayISO());
  const stage = EMBRYO_STAGES[embryoStageIndex(sp, day)]!;
  const tasks = tasksForDay(sp, day);
  const highlight = tasks.filter((t) => t.important);
  const shown = (highlight.length ? highlight : tasks).slice(0, 3);

  return (
    <Card className="mt-6">
      <CardHeader
        icon={<Egg aria-hidden className="size-5" />}
        title={batch.label ? `Ninhada: ${batch.label}` : `Ninhada de ${sp.name.toLowerCase()}`}
        description={`${batch.egg_count} ovos · nascimento previsto em ${formatDayMonth(addDaysISO(batch.started_on, sp.days))}`}
        action={
          <ButtonLink href={`/ninhadas/${batch.id}`} size="sm">
            <CalendarDays aria-hidden className="size-4" />
            Acompanhar
          </ButtonLink>
        }
      />
      <CardBody>
        <Link href={`/ninhadas/${batch.id}`} className="flex flex-col gap-5 sm:flex-row sm:items-center">
          <EggScene progress={embryoProgress(sp, day)} className="mx-auto h-40 w-32 shrink-0 sm:mx-0" title={stage.title} />
          <div className="min-w-0 flex-1 space-y-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xl font-extrabold text-text">{dayCountText(sp, day)}</span>
              <PhaseBadge species={sp} day={day} />
            </div>
            <IncubationProgress species={sp} day={day} />
            <p className="text-xs text-text-muted">{daysLeftText(sp, day)}</p>
            <p className="text-sm text-text">
              <span className="font-script text-xl text-brand-700">{stage.title}.</span> {stage.text}
            </p>
            {shown.length > 0 && (
              <ul className="space-y-1">
                {shown.map((t) => (
                  <li key={t.key} className="flex items-center gap-2 text-sm font-semibold text-brand-800">
                    <TaskIconView icon={t.icon} className="size-4 shrink-0" />
                    {t.title}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </Link>
      </CardBody>
    </Card>
  );
}

function PastList({ past }: { past: Batch[] }) {
  return (
    <ul className="mt-3 space-y-1 text-sm">
      {past.slice(0, 3).map((b) => {
        const sp = getSpecies(b.species);
        const rate = hatchRate(b.egg_count, b.hatched_count);
        return (
          <li key={b.id}>
            <Link href={`/ninhadas/${b.id}`} className="text-link hover:underline">
              {b.label ?? sp.name} ({formatDayMonth(b.started_on)})
            </Link>
            <span className="text-text-muted">
              {b.status === "finished" ? ` · ${b.hatched_count} de ${b.egg_count} nasceram (${rate}%)` : " · cancelada"}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

/** Faixa do painel com as ninhadas em andamento. */
export function ActiveBatchesStrip({ batches }: { batches: Array<Batch & { incubator_name: string }> }) {
  if (batches.length === 0) return null;
  const today = todayISO();
  return (
    <section className="mt-6">
      <h2 className="mb-3 text-base font-semibold text-text">Ninhadas em andamento</h2>
      <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {batches.map((b) => {
          const sp = getSpecies(b.species);
          const day = incubationDay(b.started_on, today);
          const important = tasksForDay(sp, day).find((t) => t.important);
          return (
            <li key={b.id}>
              <Link
                href={`/ninhadas/${b.id}`}
                className="flex items-center gap-3 rounded-[var(--radius-card)] border border-border bg-surface-raised p-3 hover:border-brand-300"
              >
                <EggScene progress={embryoProgress(sp, day)} className="h-20 w-16 shrink-0" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-bold text-text">{b.incubator_name}</p>
                  <p className="text-xs text-text-muted">
                    {b.label ?? sp.name} · {b.egg_count} ovos
                  </p>
                  <p className="mt-1 text-sm font-extrabold text-brand-800">{dayCountText(sp, day)}</p>
                  {important && <p className="truncate text-xs font-semibold text-warning-700">Hoje: {important.title}</p>}
                  <IncubationProgress species={sp} day={day} className="mt-1.5" />
                </div>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
