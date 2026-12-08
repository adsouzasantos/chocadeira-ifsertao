"use client";

import { CalendarDays } from "lucide-react";
import Link from "next/link";
import { useActionState, useState } from "react";
import {
  SPECIES,
  addDaysISO,
  formatDayMonth,
  formatWeekday,
  getSpecies,
  todayISO,
  type SpeciesId,
} from "@chocadeira/shared";
import { EggScene } from "@/components/batches/egg-scene";
import { Alert } from "@/components/ui/alert";
import { buttonClasses } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";
import { initialFormState, type FormState } from "@/lib/types";
import { cn } from "@/lib/utils";

const n1 = (v: number) => v.toLocaleString("pt-BR", { minimumFractionDigits: 1 });

interface Props {
  action: (prev: FormState, formData: FormData) => Promise<FormState>;
  cancelHref: string;
  defaults?: { species?: string; startedOn?: string; eggCount?: number | null; label?: string | null };
  /** Formulário de correção: sem a opção de mudar os alarmes */
  editing?: boolean;
}

export function BatchForm({ action, cancelHref, defaults, editing }: Props) {
  const [state, formAction] = useActionState(action, initialFormState);
  const v = state.values;
  const [species, setSpecies] = useState<SpeciesId>(getSpecies(v?.species ?? defaults?.species ?? "galinha").id);
  const [startedOn, setStartedOn] = useState(v?.startedOn ?? defaults?.startedOn ?? todayISO());
  const sp = getSpecies(species);
  const valid = /^\d{4}-\d{2}-\d{2}$/.test(startedOn);
  const today = todayISO();

  const marcos = valid
    ? [
        { label: "Entrada dos ovos", day: 0 },
        ...sp.candlingDays.map((d, i) => ({ label: i === 0 ? "1ª ovoscopia" : `${i + 1}ª ovoscopia`, day: d })),
        { label: "Parar a rolagem", day: sp.lockdownDay },
        { label: "Nascimento previsto", day: sp.days },
      ]
    : [];

  return (
    <form action={formAction} className="space-y-7" noValidate>
      {state.message && !state.ok && <Alert tone="error">{state.message}</Alert>}

      <fieldset>
        <legend className="text-sm font-medium text-text">Espécie</legend>
        <p className="mt-0.5 text-xs text-text-muted">O calendário, as tarefas e as faixas mudam conforme a ave.</p>
        <div className="mt-3 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
          {SPECIES.map((s) => {
            const checked = s.id === species;
            return (
              <label
                key={s.id}
                className={cn(
                  "flex cursor-pointer flex-col rounded-xl border p-3.5 transition-colors has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-brand-500/30",
                  checked ? "border-brand-500 bg-brand-50" : "border-border-strong bg-white hover:bg-cream-50",
                )}
              >
                <input
                  type="radio"
                  name="species"
                  value={s.id}
                  checked={checked}
                  onChange={() => setSpecies(s.id)}
                  className="sr-only"
                />
                <span className="flex items-baseline justify-between gap-2">
                  <span className="font-bold text-text">{s.name}</span>
                  <span className="text-xs font-semibold text-brand-700">{s.days} dias</span>
                </span>
                <span className="mt-1 text-xs text-text-muted">
                  {n1(s.incubation.tempMin)} a {n1(s.incubation.tempMax)} °C · {s.incubation.humMin} a {s.incubation.humMax}%
                </span>
              </label>
            );
          })}
        </div>
        {state.fieldErrors?.species && (
          <p className="mt-1.5 text-sm text-alarm-critical-text" role="alert">
            {state.fieldErrors.species}
          </p>
        )}
      </fieldset>

      <div className="grid gap-5 sm:grid-cols-2">
        <Field
          id="startedOn"
          label="Dia em que os ovos entraram"
          error={state.fieldErrors?.startedOn}
          hint="Esse é o dia 0. Pode ser hoje ou uma data passada, se já começou."
        >
          <Input
            id="startedOn"
            name="startedOn"
            type="date"
            value={startedOn}
            max={addDaysISO(today, 30)}
            min={addDaysISO(today, -60)}
            onChange={(e) => setStartedOn(e.target.value)}
            invalid={!!state.fieldErrors?.startedOn}
            required
          />
        </Field>
        <Field id="eggCount" label="Quantidade de ovos" error={state.fieldErrors?.eggCount}>
          <Input
            id="eggCount"
            name="eggCount"
            type="number"
            inputMode="numeric"
            min={1}
            max={10000}
            defaultValue={v?.eggCount ?? defaults?.eggCount ?? ""}
            invalid={!!state.fieldErrors?.eggCount}
            required
          />
        </Field>
        <Field
          id="label"
          label="Nome da ninhada"
          optional
          error={state.fieldErrors?.label}
          hint='Ex.: "Ovos da vizinha", "Ninhada de dezembro".'
        >
          <Input id="label" name="label" maxLength={60} defaultValue={v?.label ?? defaults?.label ?? ""} />
        </Field>
      </div>

      {valid && (
        <div className="flex flex-col gap-4 rounded-xl border border-border bg-cream-50 p-4 sm:flex-row sm:items-center">
          <EggScene progress={0} className="mx-auto h-28 w-24 shrink-0 sm:mx-0" />
          <div className="min-w-0 flex-1">
            <p className="flex items-center gap-1.5 text-sm font-bold text-text">
              <CalendarDays aria-hidden className="size-4 text-brand-600" />
              Datas importantes {sp.da}
            </p>
            <ul className="mt-2 grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2">
              {marcos.map((m) => {
                const date = addDaysISO(startedOn, m.day);
                return (
                  <li key={m.label} className="flex justify-between gap-3 border-b border-dashed border-border py-1">
                    <span className="text-text-muted">{m.label}</span>
                    <span className="font-semibold text-text">
                      {formatWeekday(date)}, {formatDayMonth(date)}
                    </span>
                  </li>
                );
              })}
            </ul>
          </div>
        </div>
      )}

      {!editing && (
        <label className="flex items-start gap-3 rounded-xl border border-border bg-white p-4">
          <input
            type="checkbox"
            name="applyAlarms"
            defaultChecked={v ? v.applyAlarms === "on" : true}
            className="mt-0.5 size-5 accent-brand-600"
          />
          <span className="text-sm">
            <span className="font-semibold text-text">Usar a faixa {sp.da} nos alarmes</span>
            <span className="mt-0.5 block text-text-muted">
              O site passa a avisar fora de {n1(sp.incubation.tempMin)} a {n1(sp.incubation.tempMax)} °C e{" "}
              {sp.incubation.humMin} a {sp.incubation.humMax}% de umidade. No dia de parar a rolagem você troca para a faixa
              do nascimento com um toque.
            </span>
          </span>
        </label>
      )}

      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Link href={cancelHref} className={buttonClasses("secondary")}>
          Cancelar
        </Link>
        <SubmitButton pendingText={editing ? "Salvando…" : "Iniciando…"}>
          {editing ? "Salvar correção" : "Iniciar ninhada"}
        </SubmitButton>
      </div>
    </form>
  );
}
