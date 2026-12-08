import { Egg } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { fertileHatchRate, formatDayMonth, getSpecies, hatchRate } from "@chocadeira/shared";
import { ActiveBatchesStrip } from "@/components/batches/batch-summary";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { getAllBatches } from "./data";

export const metadata: Metadata = { title: "Ninhadas" };

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-border bg-surface-raised p-4">
      <p className="text-xs font-semibold uppercase tracking-wide text-text-muted">{label}</p>
      <p className="mt-1 text-2xl font-extrabold text-text">{value}</p>
    </div>
  );
}

export default async function NinhadasPage() {
  const all = await getAllBatches();
  const active = all.filter((b) => b.status === "active");
  const closed = all.filter((b) => b.status !== "active");
  const finished = closed.filter((b) => b.status === "finished");
  const eggs = finished.reduce((s, b) => s + b.egg_count, 0);
  const hatched = finished.reduce((s, b) => s + (b.hatched_count ?? 0), 0);

  return (
    <>
      <PageHeader
        title="Ninhadas"
        description="Acompanhe cada incubação e compare os resultados. Para começar uma ninhada, abra a chocadeira."
        actions={
          <ButtonLink href="/chocadeiras" variant="secondary">
            Ver chocadeiras
          </ButtonLink>
        }
      />

      {all.length === 0 ? (
        <Card>
          <EmptyState
            icon={<Egg aria-hidden className="size-6" />}
            title="Nenhuma ninhada ainda"
            description="Abra uma chocadeira e toque em Iniciar ninhada. Você escolhe a ave e o dia em que os ovos entraram."
            action={<ButtonLink href="/chocadeiras">Escolher chocadeira</ButtonLink>}
          />
        </Card>
      ) : (
        <>
          {finished.length > 0 && (
            <div className="grid gap-3 sm:grid-cols-4">
              <Stat label="Ninhadas encerradas" value={`${finished.length}`} />
              <Stat label="Ovos incubados" value={eggs.toLocaleString("pt-BR")} />
              <Stat label="Filhotes nascidos" value={hatched.toLocaleString("pt-BR")} />
              <Stat label="Taxa média" value={eggs ? `${Math.round((hatched / eggs) * 100)}%` : "—"} />
            </div>
          )}

          <ActiveBatchesStrip batches={active} />

          {closed.length > 0 && (
            <Card className="mt-6">
              <CardHeader title="Histórico" description="Ninhadas encerradas e canceladas." />
              <CardBody className="overflow-x-auto p-0">
                <table className="w-full min-w-[40rem] text-sm">
                  <thead>
                    <tr className="border-b border-border text-left text-xs uppercase tracking-wide text-text-muted">
                      <th className="px-5 py-2.5 font-semibold">Ninhada</th>
                      <th className="px-3 py-2.5 font-semibold">Chocadeira</th>
                      <th className="px-3 py-2.5 font-semibold">Início</th>
                      <th className="px-3 py-2.5 text-right font-semibold">Ovos</th>
                      <th className="px-3 py-2.5 text-right font-semibold">Nascidos</th>
                      <th className="px-3 py-2.5 text-right font-semibold">Taxa</th>
                      <th className="px-5 py-2.5 text-right font-semibold">Férteis</th>
                    </tr>
                  </thead>
                  <tbody>
                    {closed.map((b) => {
                      const sp = getSpecies(b.species);
                      const rate = hatchRate(b.egg_count, b.hatched_count);
                      const fert = fertileHatchRate(b.egg_count, b.hatched_count, b.infertile_count);
                      return (
                        <tr key={b.id} className="border-b border-border last:border-0">
                          <td className="px-5 py-3">
                            <Link href={`/ninhadas/${b.id}`} className="font-semibold text-link hover:underline">
                              {b.label ?? sp.name}
                            </Link>
                            {b.label && <span className="text-text-muted"> · {sp.name}</span>}
                          </td>
                          <td className="px-3 py-3 text-text-muted">{b.incubator_name}</td>
                          <td className="px-3 py-3">{formatDayMonth(b.started_on)}</td>
                          <td className="px-3 py-3 text-right">{b.egg_count}</td>
                          <td className="px-3 py-3 text-right">
                            {b.status === "cancelled" ? <Badge tone="neutral">Cancelada</Badge> : b.hatched_count}
                          </td>
                          <td className="px-3 py-3 text-right font-bold">{rate === null ? "—" : `${rate}%`}</td>
                          <td className="px-5 py-3 text-right">{fert === null ? "—" : `${fert}%`}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </CardBody>
            </Card>
          )}
        </>
      )}
    </>
  );
}
