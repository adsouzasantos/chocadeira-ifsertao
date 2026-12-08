"use client";

import { Check, ChevronLeft, ChevronRight, LoaderCircle, Ruler } from "lucide-react";
import { useMemo, useState, useTransition } from "react";
import {
  EMBRYO_STAGES,
  addDaysISO,
  embryoProgress,
  embryoStageIndex,
  formatDayMonth,
  formatLongDate,
  formatWeekday,
  getSpecies,
  milestone,
  phaseOf,
  targetFor,
  tasksForDay,
  type DayTask,
} from "@chocadeira/shared";
import { applyPhaseAlarms, toggleBatchTask } from "@/app/(app)/ninhadas/actions";
import { EggScene } from "@/components/batches/egg-scene";
import { IncubationProgress, PhaseBadge, TaskIconView, dayCountText, daysLeftText } from "@/components/batches/batch-ui";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { num } from "@/lib/instrumentation";
import type { AlarmSettings, Batch, BatchCheck } from "@/lib/types";
import { cn } from "@/lib/utils";

const n1 = (v: number) => v.toLocaleString("pt-BR", { minimumFractionDigits: 1 });

interface Props {
  batch: Batch;
  checks: BatchCheck[];
  today: string;
  canEdit: boolean;
  settings: AlarmSettings | null;
}

export function BatchTracker({ batch, checks, today, canEdit, settings }: Props) {
  const sp = getSpecies(batch.species);
  const lastDay = sp.hatchWindow[1] + 1;
  const todayDay = Math.round((Date.parse(today) - Date.parse(batch.started_on)) / 86400000);
  const active = batch.status === "active";
  const [day, setDay] = useState(Math.min(lastDay, Math.max(0, todayDay)));
  const [done, setDone] = useState(() => new Set(checks.map((c) => `${c.day}:${c.task_key}`)));
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [, startTransition] = useTransition();

  const date = addDaysISO(batch.started_on, day);
  const tasks = useMemo(() => tasksForDay(sp, day), [sp, day]);
  const stage = EMBRYO_STAGES[embryoStageIndex(sp, day)]!;
  const target = targetFor(sp, day);
  const isToday = day === todayDay;
  const isFuture = day > todayDay;

  // Os limites de alarme atuais combinam com a fase do dia de hoje?
  const todayTarget = targetFor(sp, Math.max(0, todayDay));
  const alarmMismatch =
    active &&
    settings !== null &&
    todayDay >= 0 &&
    (num(settings.temp_min_c) !== todayTarget.tempMin ||
      num(settings.temp_max_c) !== todayTarget.tempMax ||
      num(settings.humidity_min_pct) !== todayTarget.humMin ||
      num(settings.humidity_max_pct) !== todayTarget.humMax);
  const todayPhase = Math.max(0, todayDay) >= sp.lockdownDay ? "nascimento" : "incubacao";

  function toggle(task: DayTask) {
    const key = `${day}:${task.key}`;
    const next = !done.has(key);
    setDone((s) => {
      const n = new Set(s);
      if (next) n.add(key);
      else n.delete(key);
      return n;
    });
    setBusyKey(key);
    startTransition(async () => {
      const r = await toggleBatchTask(batch.id, day, task.key, next);
      setBusyKey(null);
      if (!r.ok) {
        setDone((s) => {
          const n = new Set(s);
          if (next) n.delete(key);
          else n.add(key);
          return n;
        });
        setMessage({ ok: false, text: r.message ?? "Não foi possível salvar." });
      }
    });
  }

  function applyAlarms(phase: "incubacao" | "nascimento") {
    setMessage(null);
    setBusyKey(`alarme-${phase}`);
    startTransition(async () => {
      const r = await applyPhaseAlarms(batch.id, phase);
      setBusyKey(null);
      setMessage({ ok: r.ok, text: r.message ?? (r.ok ? "Pronto." : "Não foi possível.") });
    });
  }

  const days = Array.from({ length: lastDay + 1 }, (_, i) => i);
  const allDone = (d: number) => {
    const t = tasksForDay(sp, d);
    return t.length > 0 && t.every((x) => done.has(`${d}:${x.key}`));
  };

  return (
    <div className="space-y-6">
      {alarmMismatch && canEdit && (
        <div className="flex flex-col gap-3 rounded-xl border border-warning-100 bg-warning-50 px-4 py-3 text-sm text-warning-700 sm:flex-row sm:items-center sm:justify-between">
          <p>
            Os limites de alarme estão em {n1(num(settings!.temp_min_c)!)} a {n1(num(settings!.temp_max_c)!)} °C e{" "}
            {num(settings!.humidity_min_pct)} a {num(settings!.humidity_max_pct)}%. Para{" "}
            {todayPhase === "nascimento" ? "a fase de nascimento" : "a incubação"} {sp.da} o certo é{" "}
            {n1(todayTarget.tempMin)} a {n1(todayTarget.tempMax)} °C e {todayTarget.humMin} a {todayTarget.humMax}%.
          </p>
          <Button size="sm" onClick={() => applyAlarms(todayPhase)} disabled={busyKey !== null}>
            {busyKey === `alarme-${todayPhase}` && <LoaderCircle aria-hidden className="size-4 animate-spin" />}
            Usar a faixa certa
          </Button>
        </div>
      )}
      {message && (
        <p
          role={message.ok ? "status" : "alert"}
          className={cn(
            "rounded-lg border px-3.5 py-2.5 text-sm",
            message.ok ? "border-brand-200 bg-brand-50 text-brand-900" : "border-alert-100 bg-alert-50 text-alert-800",
          )}
        >
          {message.text}
        </p>
      )}

      <div className="grid gap-5 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
        {/* O ovo no dia */}
        <Card className="overflow-hidden">
          <div className="flex items-center justify-between gap-2 border-b border-border px-3 py-2.5">
            <Button
              size="sm"
              variant="ghost"
              onClick={() => setDay((d) => Math.max(0, d - 1))}
              disabled={day === 0}
              aria-label="Dia anterior"
            >
              <ChevronLeft aria-hidden className="size-5" />
            </Button>
            <div className="text-center">
              <p className="text-lg font-extrabold leading-tight text-text">{dayCountText(sp, day)}</p>
              <p className="text-xs text-text-muted">
                {formatWeekday(date)}, {formatLongDate(date)}
                {isToday && <span className="ml-1.5 rounded-full bg-brand-700 px-1.5 py-px text-[0.6875rem] font-bold text-white">hoje</span>}
              </p>
            </div>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => setDay((d) => Math.min(lastDay, d + 1))}
              disabled={day === lastDay}
              aria-label="Próximo dia"
            >
              <ChevronRight aria-hidden className="size-5" />
            </Button>
          </div>
          <div className="bg-[radial-gradient(circle_at_50%_40%,#fff6dc,transparent_70%)] px-6 pt-4">
            <EggScene
              progress={embryoProgress(sp, day)}
              className="mx-auto h-64 w-52 sm:h-72 sm:w-60"
              title={`Ovo de ${sp.name.toLowerCase()} no dia ${day}: ${stage.title}`}
            />
          </div>
          <CardBody className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <PhaseBadge species={sp} day={day} />
              <span className="text-xs text-text-muted">{daysLeftText(sp, day)}</span>
            </div>
            <IncubationProgress species={sp} day={day} />
            <div>
              <h3 className="font-script text-2xl leading-tight text-brand-700">{stage.title}</h3>
              <p className="mt-1 text-[0.9375rem] leading-relaxed text-text">{stage.text}</p>
              {stage.size && sp.id === "galinha" && (
                <p className="mt-2 inline-flex items-center gap-1.5 text-xs font-semibold text-text-muted">
                  <Ruler aria-hidden className="size-3.5" />
                  Tamanho aproximado do embrião: {stage.size}
                </p>
              )}
              {sp.id !== "galinha" && (
                <p className="mt-2 text-xs text-text-muted">
                  {sp.na.charAt(0).toUpperCase() + sp.na.slice(1)} as fases são as mesmas da galinha, num ritmo de {sp.days} dias.
                </p>
              )}
            </div>
            {todayDay !== day && (
              <button
                type="button"
                onClick={() => setDay(Math.min(lastDay, Math.max(0, todayDay)))}
                className="text-sm font-semibold text-link hover:underline"
              >
                Voltar para hoje
              </button>
            )}
          </CardBody>
        </Card>

        {/* O que fazer no dia */}
        <Card>
          <CardHeader
            title={isToday ? "O que fazer hoje" : `O que fazer no dia ${day}`}
            description={
              <>
                Ajuste certo: <strong className="text-text">{n1(target.tempMin)} a {n1(target.tempMax)} °C</strong> e umidade de{" "}
                <strong className="text-text">
                  {target.humMin} a {target.humMax}%
                </strong>
                {phaseOf(sp, day) === "nascimento" || phaseOf(sp, day) === "encerramento" ? ". Rolagem desligada." : ". Rolagem ligada."}
              </>
            }
          />
          <CardBody>
            {isFuture && active && (
              <p className="mb-3 rounded-lg bg-cream-200 px-3 py-2 text-xs text-ink-700">
                Esse dia ainda não chegou. Dá para ver o que vem pela frente; marcar como feito só no dia.
              </p>
            )}
            <ul className="space-y-2.5">
              {tasks.map((t) => {
                const key = `${day}:${t.key}`;
                const checked = done.has(key);
                const canCheck = canEdit && active && !isFuture && !t.action;
                return (
                  <li
                    key={t.key}
                    className={cn(
                      "flex gap-3 rounded-xl border p-3.5 transition-colors",
                      checked ? "border-brand-200 bg-brand-50/60" : t.important ? "border-leaf-300 bg-leaf-50" : "border-border bg-white",
                    )}
                  >
                    {t.action ? (
                      <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full bg-brand-100 text-brand-700">
                        <TaskIconView icon={t.icon} />
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => canCheck && toggle(t)}
                        disabled={!canCheck || busyKey === key}
                        aria-pressed={checked}
                        aria-label={checked ? `Desmarcar: ${t.title}` : `Marcar como feito: ${t.title}`}
                        className={cn(
                          "mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full border-2 transition-colors",
                          checked ? "border-brand-600 bg-brand-600 text-white" : "border-border-strong bg-white text-brand-700",
                          canCheck ? "cursor-pointer hover:border-brand-500" : "cursor-default opacity-80",
                        )}
                      >
                        {checked ? <Check aria-hidden className="size-4" strokeWidth={3} /> : <TaskIconView icon={t.icon} className="size-3.5" />}
                      </button>
                    )}
                    <div className="min-w-0 flex-1">
                      <p className={cn("font-bold text-text", checked && "text-brand-800 line-through decoration-brand-300")}>
                        {t.title}
                      </p>
                      <p className="mt-0.5 text-sm leading-relaxed text-text-muted">{t.detail}</p>
                      {t.action && canEdit && active && (t.action === "alarme-incubacao" || t.action === "alarme-nascimento") && (
                        <Button
                          size="sm"
                          variant="secondary"
                          className="mt-2"
                          onClick={() => applyAlarms(t.action === "alarme-nascimento" ? "nascimento" : "incubacao")}
                          disabled={busyKey !== null}
                        >
                          {busyKey === `alarme-${t.action === "alarme-nascimento" ? "nascimento" : "incubacao"}` && (
                            <LoaderCircle aria-hidden className="size-4 animate-spin" />
                          )}
                          Mudar os limites agora
                        </Button>
                      )}
                      {t.action === "encerrar" && canEdit && active && (
                        <a href="#resultado" className={cn("mt-2 inline-flex h-9 items-center rounded-lg bg-brand-700 px-3 text-sm font-medium text-white hover:bg-brand-800")}>
                          Registrar resultado
                        </a>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          </CardBody>
        </Card>
      </div>

      {/* Calendário */}
      <Card>
        <CardHeader
          title="Calendário da ninhada"
          description={`Toque em um dia para ver o ovo e as tarefas. Nascimento previsto: ${formatWeekday(addDaysISO(batch.started_on, sp.days))}, ${formatLongDate(addDaysISO(batch.started_on, sp.days))}.`}
        />
        <CardBody>
          <ol className="grid grid-cols-4 gap-2 sm:grid-cols-6 lg:grid-cols-8">
            {days.map((d) => {
              const m = milestone(sp, d);
              const phase = phaseOf(sp, d);
              const iso = addDaysISO(batch.started_on, d);
              const selected = d === day;
              const isTodayCell = d === todayDay;
              const past = d < todayDay;
              const complete = allDone(d);
              return (
                <li key={d}>
                  <button
                    type="button"
                    onClick={() => setDay(d)}
                    aria-current={isTodayCell ? "date" : undefined}
                    aria-pressed={selected}
                    className={cn(
                      "relative flex h-full min-h-20 w-full flex-col items-start rounded-xl border p-2 text-left transition-colors",
                      phase === "nascimento" || phase === "encerramento" ? "bg-warning-50/70" : d === 0 ? "bg-leaf-50" : "bg-white",
                      selected ? "border-brand-600 ring-2 ring-brand-500/40" : "border-border hover:border-brand-300",
                      past && !selected && "opacity-75",
                    )}
                  >
                    <span className="flex w-full items-center justify-between">
                      <span className={cn("text-sm font-extrabold", isTodayCell ? "text-brand-700" : "text-text")}>{d}</span>
                      {complete && <Check aria-label="tudo feito" className="size-4 text-brand-600" strokeWidth={3} />}
                    </span>
                    <span className="text-[0.6875rem] text-text-muted">
                      {formatWeekday(iso)} {formatDayMonth(iso)}
                    </span>
                    {m && (
                      <span className="mt-auto flex items-center gap-1 pt-1 text-[0.6875rem] font-semibold leading-tight text-brand-800">
                        <TaskIconView icon={m.icon} className="size-3 shrink-0" />
                        {m.label}
                      </span>
                    )}
                    {isTodayCell && (
                      <span className="absolute -top-2 right-2 rounded-full bg-brand-700 px-1.5 text-[0.625rem] font-bold text-white">hoje</span>
                    )}
                  </button>
                </li>
              );
            })}
          </ol>
        </CardBody>
      </Card>
    </div>
  );
}
