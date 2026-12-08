import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BatchForm } from "@/components/batches/batch-form";
import { Card, CardBody } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { updateBatch } from "../../actions";
import { getBatch } from "../../data";

export const metadata: Metadata = { title: "Corrigir ninhada" };

export default async function EditarNinhadaPage({ params }: { params: Promise<{ batchId: string }> }) {
  const { batchId } = await params;
  const { batch, incubator, canEdit } = await getBatch(batchId);
  if (!canEdit || batch.status !== "active") notFound();

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title="Corrigir ninhada" description={`${incubator.name}: ajuste a espécie, a data de início ou a quantidade de ovos.`} />
      <Card>
        <CardBody className="py-6">
          <BatchForm
            editing
            action={updateBatch.bind(null, batchId)}
            cancelHref={`/ninhadas/${batchId}`}
            defaults={{ species: batch.species, startedOn: batch.started_on, eggCount: batch.egg_count, label: batch.label }}
          />
        </CardBody>
      </Card>
    </div>
  );
}
