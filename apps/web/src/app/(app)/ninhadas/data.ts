import "server-only";
import { notFound } from "next/navigation";
import { getSession } from "@/lib/session";
import type { AlarmSettings, Batch, BatchCheck } from "@/lib/types";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const BATCH_COLUMNS =
  "id, organization_id, incubator_id, species, label, started_on, egg_count, status, hatched_count, infertile_count, notes, finished_on, created_at, updated_at";

/** Ninhada em andamento de uma chocadeira (ou null). */
export async function getActiveBatch(incubatorId: string) {
  const { supabase } = await getSession();
  const { data } = await supabase
    .from("batches")
    .select(BATCH_COLUMNS)
    .eq("incubator_id", incubatorId)
    .eq("status", "active")
    .maybeSingle();
  return (data as Batch | null) ?? null;
}

/** Ninhadas encerradas ou canceladas de uma chocadeira, mais recentes primeiro. */
export async function getPastBatches(incubatorId: string, limit = 6) {
  const { supabase } = await getSession();
  const { data } = await supabase
    .from("batches")
    .select(BATCH_COLUMNS)
    .eq("incubator_id", incubatorId)
    .neq("status", "active")
    .order("started_on", { ascending: false })
    .limit(limit);
  return (data ?? []) as Batch[];
}

/** Ninhada com a chocadeira, os limites atuais e as tarefas marcadas. */
export async function getBatch(batchId: string) {
  if (!UUID.test(batchId)) notFound();
  const { supabase, role } = await getSession();
  const { data, error } = await supabase
    .from("batches")
    .select(`${BATCH_COLUMNS}, incubator:incubators(id, name, egg_capacity, settings:alarm_settings(*))`)
    .eq("id", batchId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) notFound();

  const { data: checks } = await supabase.from("batch_checks").select("day, task_key, done_at").eq("batch_id", batchId);

  const raw = data as unknown as Batch & {
    incubator: { id: string; name: string; egg_capacity: number | null; settings: AlarmSettings | AlarmSettings[] | null };
  };
  const settings = Array.isArray(raw.incubator.settings) ? (raw.incubator.settings[0] ?? null) : raw.incubator.settings;
  const { incubator, ...batch } = raw;
  return {
    batch: batch as Batch,
    incubator: { id: incubator.id, name: incubator.name, egg_capacity: incubator.egg_capacity },
    settings,
    checks: (checks ?? []) as BatchCheck[],
    canEdit: role === "owner" || role === "operator",
  };
}

/** Todas as ninhadas da organização, com o nome da chocadeira. */
export async function getAllBatches() {
  const { supabase } = await getSession();
  const { data } = await supabase
    .from("batches")
    .select(`${BATCH_COLUMNS}, incubator:incubators(name)`)
    .order("started_on", { ascending: false })
    .limit(200);
  return ((data ?? []) as unknown as Array<Batch & { incubator: { name: string } | null }>).map((b) => ({
    ...b,
    incubator_name: b.incubator?.name ?? "Chocadeira",
  }));
}
