import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { formatLongDate, getSpecies, incubationDay, todayISO } from "@chocadeira/shared";
import { BatchResult } from "@/components/batches/batch-result";
import { BatchTracker } from "@/components/batches/batch-tracker";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { getBatch } from "../data";

export async function generateMetadata({ params }: { params: Promise<{ batchId: string }> }): Promise<Metadata> {
  const { batch } = await getBatch((await params).batchId);
  return { title: batch.label ?? `Ninhada de ${getSpecies(batch.species).name.toLowerCase()}` };
}

export default async function NinhadaPage({
  params,
  searchParams,
}: {
  params: Promise<{ batchId: string }>;
  searchParams: Promise<{ nova?: string; salvo?: string }>;
}) {
  const { batchId } = await params;
  const { nova, salvo } = await searchParams;
  const { batch, incubator, settings, checks, canEdit } = await getBatch(batchId);
  const sp = getSpecies(batch.species);
  const today = todayISO();
  const day = incubationDay(batch.started_on, today);

  return (
    <>
      <Link
        href={`/chocadeiras/${incubator.id}`}
        className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-link hover:underline"
      >
        <ArrowLeft aria-hidden className="size-4" />
        {incubator.name}
      </Link>

      <div className="mb-5 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-semibold tracking-tight sm:text-[1.75rem]">
              {batch.label ?? `Ninhada de ${sp.name.toLowerCase()}`}
            </h1>
            {batch.status === "finished" && <Badge tone="success">Encerrada</Badge>}
            {batch.status === "cancelled" && <Badge tone="neutral">Cancelada</Badge>}
          </div>
          <p className="mt-0.5 text-sm text-text-muted">
            {sp.name} · {batch.egg_count} ovos · ovos colocados em {formatLongDate(batch.started_on)}
          </p>
        </div>
      </div>

      {nova && (
        <div className="mb-5">
          <Alert tone="success">
            Ninhada iniciada! Volte aqui todo dia: o ovo e as tarefas mudam conforme os dias passam.
          </Alert>
        </div>
      )}
      {salvo && (
        <div className="mb-5">
          <Alert tone="success">Dados da ninhada corrigidos.</Alert>
        </div>
      )}

      <BatchTracker batch={batch} checks={checks} today={today} canEdit={canEdit} settings={settings} />

      <div className="mt-6">
        <BatchResult batch={batch} canEdit={canEdit} inWindow={day >= sp.hatchWindow[0]} />
      </div>
    </>
  );
}
