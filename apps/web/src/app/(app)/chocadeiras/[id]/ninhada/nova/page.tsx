import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { BatchForm } from "@/components/batches/batch-form";
import { Card, CardBody } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { createBatch } from "../../../../ninhadas/actions";
import { getActiveBatch } from "../../../../ninhadas/data";
import { getIncubator } from "../../data";

export const metadata: Metadata = { title: "Nova ninhada" };

export default async function NovaNinhadaPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { incubator, canEdit } = await getIncubator(id);
  if (!canEdit) notFound();
  const active = await getActiveBatch(id);
  if (active) redirect(`/ninhadas/${active.id}`);

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader
        title="Nova ninhada"
        description={`${incubator.name}: escolha a ave e o dia em que os ovos entraram. O calendário é montado na hora.`}
      />
      <Card>
        <CardBody className="py-6">
          <BatchForm
            action={createBatch.bind(null, id)}
            cancelHref={`/chocadeiras/${id}`}
            defaults={{ eggCount: incubator.egg_capacity }}
          />
        </CardBody>
      </Card>
    </div>
  );
}
