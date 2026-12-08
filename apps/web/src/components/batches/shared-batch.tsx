"use client";

import { ChevronLeft, ChevronRight, Egg } from "lucide-react";
import { useState } from "react";
import {
  EMBRYO_STAGES,
  addDaysISO,
  embryoProgress,
  embryoStageIndex,
  formatLongDate,
  formatWeekday,
  getSpecies,
  incubationDay,
  todayISO,
} from "@chocadeira/shared";
import { EggScene } from "@/components/batches/egg-scene";
import { IncubationProgress, PhaseBadge, dayCountText, daysLeftText } from "@/components/batches/batch-ui";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import type { Batch } from "@/lib/types";

/** Para quem recebeu o link: como está o ovo hoje, com setas para ver outros dias. */
export function SharedBatchCard({ batch }: { batch: Pick<Batch, "species" | "label" | "started_on" | "egg_count"> }) {
  const sp = getSpecies(batch.species);
  const todayDay = incubationDay(batch.started_on, todayISO());
  const last = sp.hatchWindow[1];
  const [day, setDay] = useState(Math.min(last, Math.max(0, todayDay)));
  const stage = EMBRYO_STAGES[embryoStageIndex(sp, day)]!;
  const date = addDaysISO(batch.started_on, day);

  return (
    <Card>
      <CardHeader
        icon={<Egg aria-hidden className="size-5" />}
        title={batch.label ? `Ninhada: ${batch.label}` : `Ninhada de ${sp.name.toLowerCase()}`}
        description={`${batch.egg_count} ovos · nascimento previsto para ${formatLongDate(addDaysISO(batch.started_on, sp.days))}`}
      />
      <CardBody className="grid items-center gap-5 sm:grid-cols-[auto_1fr]">
        <div className="flex items-center justify-center gap-1">
          <Button size="sm" variant="ghost" onClick={() => setDay((d) => Math.max(0, d - 1))} disabled={day === 0} aria-label="Dia anterior">
            <ChevronLeft aria-hidden className="size-5" />
          </Button>
          <EggScene progress={embryoProgress(sp, day)} className="h-52 w-44" title={stage.title} />
          <Button size="sm" variant="ghost" onClick={() => setDay((d) => Math.min(last, d + 1))} disabled={day === last} aria-label="Próximo dia">
            <ChevronRight aria-hidden className="size-5" />
          </Button>
        </div>
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xl font-extrabold">{dayCountText(sp, day)}</span>
            <PhaseBadge species={sp} day={day} />
          </div>
          <p className="text-xs text-text-muted">
            {formatWeekday(date)}, {formatLongDate(date)}
            {day === todayDay ? " (hoje)" : ""} · {daysLeftText(sp, day)}
          </p>
          <IncubationProgress species={sp} day={day} />
          <h3 className="font-script text-2xl leading-tight text-brand-700">{stage.title}</h3>
          <p className="text-[0.9375rem] leading-relaxed">{stage.text}</p>
          {day !== Math.min(last, Math.max(0, todayDay)) && (
            <button type="button" onClick={() => setDay(Math.min(last, Math.max(0, todayDay)))} className="text-sm font-semibold text-link hover:underline">
              Voltar para hoje
            </button>
          )}
        </div>
      </CardBody>
    </Card>
  );
}
