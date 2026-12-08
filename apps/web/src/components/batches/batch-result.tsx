"use client";

import { Ban, Bird, Pencil, RotateCcw, Trash2 } from "lucide-react";
import Link from "next/link";
import { useActionState, useState, useTransition } from "react";
import { fertileHatchRate, getSpecies, hatchRate } from "@chocadeira/shared";
import { cancelBatch, deleteBatch, finishBatch, reopenBatch } from "@/app/(app)/ninhadas/actions";
import { Alert } from "@/components/ui/alert";
import { Button, buttonClasses } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Field, Input, Textarea } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";
import { initialFormState, type Batch } from "@/lib/types";
import { formatDate } from "@/lib/utils";

function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="rounded-xl border border-border bg-white p-4">
      <p className="text-xs font-semibold uppercase tracking-wide text-text-muted">{label}</p>
      <p className="mt-1 text-3xl font-extrabold text-text">{value}</p>
      {hint && <p className="mt-0.5 text-xs text-text-muted">{hint}</p>}
    </div>
  );
}

/** Resultado da ninhada (encerrada) ou formulário para registrar quantos nasceram. */
export function BatchResult({ batch, canEdit, inWindow }: { batch: Batch; canEdit: boolean; inWindow: boolean }) {
  const sp = getSpecies(batch.species);
  const [state, formAction] = useActionState(finishBatch.bind(null, batch.id), initialFormState);
  const [hatched, setHatched] = useState(state.values?.hatchedCount ?? "");
  const [infertile, setInfertile] = useState(state.values?.infertileCount ?? "");
  const h = hatched === "" ? null : Number(hatched);
  const inf = infertile === "" ? null : Number(infertile);
  const preview = h !== null && Number.isFinite(h) ? hatchRate(batch.egg_count, h) : null;

  if (batch.status === "finished") {
    const rate = hatchRate(batch.egg_count, batch.hatched_count);
    const fertile = fertileHatchRate(batch.egg_count, batch.hatched_count, batch.infertile_count);
    return (
      <Card id="resultado">
        <CardHeader
          icon={<Bird aria-hidden className="size-5" />}
          title="Resultado da ninhada"
          description={batch.finished_on ? `Encerrada em ${formatDate(`${batch.finished_on}T12:00:00Z`)}.` : undefined}
        />
        <CardBody className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <Stat label={`${sp.chickPlural} nascidos`} value={`${batch.hatched_count}`} hint={`de ${batch.egg_count} ovos`} />
            <Stat label="Taxa de nascimento" value={rate === null ? "—" : `${rate}%`} hint="sobre todos os ovos" />
            <Stat
              label="Dos ovos férteis"
              value={fertile === null ? "—" : `${fertile}%`}
              hint={batch.infertile_count === null ? "informe os claros para calcular" : `${batch.infertile_count} ovos claros`}
            />
          </div>
          {batch.notes && <p className="whitespace-pre-line rounded-lg bg-cream-200 px-3.5 py-2.5 text-sm text-ink-700">{batch.notes}</p>}
          {canEdit && <BatchAdmin batch={batch} />}
        </CardBody>
      </Card>
    );
  }

  if (batch.status === "cancelled") {
    return (
      <Card id="resultado">
        <CardHeader icon={<Ban aria-hidden className="size-5" />} title="Ninhada cancelada" />
        <CardBody className="space-y-4">
          {batch.notes && <p className="whitespace-pre-line text-sm text-ink-700">{batch.notes}</p>}
          {canEdit && <BatchAdmin batch={batch} />}
        </CardBody>
      </Card>
    );
  }

  if (!canEdit) return null;

  return (
    <Card id="resultado" className={inWindow ? "border-brand-300" : undefined}>
      <CardHeader
        icon={<Bird aria-hidden className="size-5" />}
        title="Encerrar e registrar o resultado"
        description={
          inWindow
            ? `Quando terminar o nascimento, conte os ${sp.chickPlural} e informe aqui.`
            : "Use no fim do nascimento. Se a ninhada se perdeu antes, você pode cancelar abaixo."
        }
      />
      <CardBody className="space-y-5">
        {state.ok && state.message && <Alert tone="success">{state.message}</Alert>}
        {!state.ok && state.message && <Alert tone="error">{state.message}</Alert>}
        <form action={formAction} className="space-y-4" noValidate>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field id="hatchedCount" label={`Quantos ${sp.chickPlural} nasceram?`} error={state.fieldErrors?.hatchedCount}>
              <Input
                id="hatchedCount"
                name="hatchedCount"
                type="number"
                inputMode="numeric"
                min={0}
                max={batch.egg_count}
                value={hatched}
                onChange={(e) => setHatched(e.target.value)}
                invalid={!!state.fieldErrors?.hatchedCount}
                required
              />
            </Field>
            <Field
              id="infertileCount"
              label="Ovos claros retirados na ovoscopia"
              optional
              error={state.fieldErrors?.infertileCount}
              hint="Ajuda a separar ovo não fecundado de problema na incubação."
            >
              <Input
                id="infertileCount"
                name="infertileCount"
                type="number"
                inputMode="numeric"
                min={0}
                max={batch.egg_count}
                value={infertile}
                onChange={(e) => setInfertile(e.target.value)}
              />
            </Field>
          </div>
          <Field id="notes" label="Observações" optional hint="Ex.: faltou energia no dia 12; ovos de galinha caipira.">
            <Textarea id="notes" name="notes" maxLength={1000} defaultValue={state.values?.notes ?? ""} />
          </Field>
          {preview !== null && (
            <p className="text-sm text-text-muted">
              Isso dá <strong className="text-text">{preview}%</strong> de nascimento sobre {batch.egg_count} ovos
              {inf !== null && batch.egg_count - inf > 0 && h !== null
                ? ` e ${fertileHatchRate(batch.egg_count, h, inf)}% sobre os ${batch.egg_count - inf} férteis`
                : ""}
              .
            </p>
          )}
          <div className="flex justify-end">
            <SubmitButton pendingText="Salvando…">Encerrar ninhada</SubmitButton>
          </div>
        </form>
        <BatchAdmin batch={batch} />
      </CardBody>
    </Card>
  );
}

/** Corrigir, cancelar, reabrir ou excluir, sempre com confirmação. */
function BatchAdmin({ batch }: { batch: Batch }) {
  const [confirm, setConfirm] = useState<null | "cancel" | "delete">(null);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function run(fn: () => Promise<{ ok: boolean; message?: string }>) {
    setError(null);
    startTransition(async () => {
      const r = await fn();
      if (!r.ok) setError(r.message ?? "Não foi possível.");
      else setConfirm(null);
    });
  }

  return (
    <div className="border-t border-border pt-4">
      {error && (
        <p role="alert" className="mb-3 text-sm text-alarm-critical-text">
          {error}
        </p>
      )}
      {confirm === "cancel" ? (
        <div className="space-y-2">
          <label htmlFor="cancel-reason" className="text-sm font-medium text-text">
            Cancelar a ninhada? Conte o motivo (opcional):
          </label>
          <Input id="cancel-reason" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={300} />
          <div className="flex gap-2">
            <Button size="sm" variant="danger" disabled={pending} onClick={() => run(() => cancelBatch(batch.id, reason))}>
              {pending ? "Cancelando…" : "Sim, cancelar"}
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setConfirm(null)} disabled={pending}>
              Voltar
            </Button>
          </div>
        </div>
      ) : confirm === "delete" ? (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm text-text">Excluir de vez esta ninhada e o que foi marcado nela?</span>
          <Button size="sm" variant="danger" disabled={pending} onClick={() => run(() => deleteBatch(batch.id, batch.incubator_id))}>
            {pending ? "Excluindo…" : "Sim, excluir"}
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setConfirm(null)} disabled={pending}>
            Voltar
          </Button>
        </div>
      ) : (
        <div className="flex flex-wrap gap-2">
          {batch.status === "active" ? (
            <>
              <Link href={`/ninhadas/${batch.id}/editar`} className={buttonClasses("secondary", "sm")}>
                <Pencil aria-hidden className="size-4" />
                Corrigir dados
              </Link>
              <Button size="sm" variant="ghost" onClick={() => setConfirm("cancel")}>
                <Ban aria-hidden className="size-4" />
                Cancelar ninhada
              </Button>
            </>
          ) : (
            <Button size="sm" variant="secondary" disabled={pending} onClick={() => run(() => reopenBatch(batch.id))}>
              <RotateCcw aria-hidden className="size-4" />
              {pending ? "Reabrindo…" : "Reabrir"}
            </Button>
          )}
          <Button size="sm" variant="ghost" className="text-alert-700 hover:bg-alert-50" onClick={() => setConfirm("delete")}>
            <Trash2 aria-hidden className="size-4" />
            Excluir
          </Button>
        </div>
      )}
    </div>
  );
}
