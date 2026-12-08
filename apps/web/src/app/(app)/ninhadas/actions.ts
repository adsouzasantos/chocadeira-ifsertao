"use server";

import { finishBatchSchema, fieldErrorsFrom, getSpecies, newBatchSchema, type Faixa } from "@chocadeira/shared";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/session";
import type { FormState } from "@/lib/types";

type Supa = Awaited<ReturnType<typeof getSession>>["supabase"];

function readBatchForm(formData: FormData) {
  const values = {
    species: String(formData.get("species") ?? ""),
    startedOn: String(formData.get("startedOn") ?? ""),
    eggCount: String(formData.get("eggCount") ?? ""),
    label: String(formData.get("label") ?? ""),
    applyAlarms: formData.get("applyAlarms") === "on" ? "on" : "",
  };
  const parsed = newBatchSchema.safeParse({
    ...values,
    label: values.label || undefined,
    applyAlarms: values.applyAlarms === "on",
  });
  return { values, parsed };
}

function batchError(error: { code?: string; hint?: string | null }): string {
  if (error.code === "42501") return "Você não tem permissão para mexer nas ninhadas desta chocadeira.";
  if (error.hint === "batch_active") return "Esta chocadeira já tem uma ninhada em andamento. Encerre ou cancele antes de começar outra.";
  if (error.hint === "batch_date_invalid") return "A data de início precisa estar entre 60 dias atrás e 30 dias à frente.";
  if (error.hint === "batch_counts_invalid") return "Os números não fecham: nascidos mais inférteis passam do total de ovos.";
  if (error.hint === "batch_closed") return "Esta ninhada já foi encerrada.";
  return "Não foi possível salvar. Tente novamente em instantes.";
}

/** Coloca nos limites de alarme a faixa da espécie para a fase. */
async function applyRange(supabase: Supa, incubatorId: string, f: Faixa, preset: string) {
  const { error } = await supabase
    .from("alarm_settings")
    .update({
      temp_min_c: f.tempMin,
      temp_max_c: f.tempMax,
      humidity_min_pct: f.humMin,
      humidity_max_pct: f.humMax,
      preset,
    })
    .eq("incubator_id", incubatorId);
  return error;
}

/** Inicia uma ninhada e leva para o acompanhamento. */
export async function createBatch(incubatorId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const { values, parsed } = readBatchForm(formData);
  if (!parsed.success) return { ok: false, fieldErrors: fieldErrorsFrom(parsed.error.issues), values };
  const d = parsed.data;

  const { supabase } = await getSession();
  const { data, error } = await supabase
    .rpc("create_batch", {
      p_incubator_id: incubatorId,
      p_species: d.species,
      p_started_on: d.startedOn,
      p_egg_count: d.eggCount,
      p_label: d.label ?? null,
    })
    .single();
  if (error || !data) return { ok: false, message: error ? batchError(error) : batchError({}), values };

  if (d.applyAlarms) {
    const sp = getSpecies(d.species);
    await applyRange(supabase, incubatorId, sp.incubation, `${sp.id}-incubacao`);
  }

  revalidatePath(`/chocadeiras/${incubatorId}`);
  revalidatePath("/ninhadas");
  redirect(`/ninhadas/${(data as { id: string }).id}?nova=1`);
}

/** Corrige espécie, data, quantidade ou nome de uma ninhada em andamento. */
export async function updateBatch(batchId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const { values, parsed } = readBatchForm(formData);
  if (!parsed.success) return { ok: false, fieldErrors: fieldErrorsFrom(parsed.error.issues), values };
  const d = parsed.data;

  const { supabase } = await getSession();
  const { data, error } = await supabase
    .rpc("update_batch", {
      p_batch_id: batchId,
      p_species: d.species,
      p_started_on: d.startedOn,
      p_egg_count: d.eggCount,
      p_label: d.label ?? null,
    })
    .single();
  if (error || !data) return { ok: false, message: error ? batchError(error) : batchError({}), values };

  revalidatePath(`/ninhadas/${batchId}`);
  revalidatePath(`/chocadeiras/${(data as { incubator_id: string }).incubator_id}`);
  redirect(`/ninhadas/${batchId}?salvo=1`);
}

/** Encerra com o resultado: quantos nasceram (e, se souber, quantos eram claros). */
export async function finishBatch(batchId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const values = {
    hatchedCount: String(formData.get("hatchedCount") ?? ""),
    infertileCount: String(formData.get("infertileCount") ?? ""),
    notes: String(formData.get("notes") ?? ""),
  };
  const parsed = finishBatchSchema.safeParse({
    hatchedCount: values.hatchedCount,
    infertileCount: values.infertileCount === "" ? null : values.infertileCount,
    notes: values.notes || undefined,
  });
  if (!parsed.success) return { ok: false, fieldErrors: fieldErrorsFrom(parsed.error.issues), values };
  const d = parsed.data;

  const { supabase } = await getSession();
  const { data, error } = await supabase
    .rpc("finish_batch", {
      p_batch_id: batchId,
      p_hatched_count: d.hatchedCount,
      p_infertile_count: d.infertileCount,
      p_notes: d.notes ?? null,
    })
    .single();
  if (error || !data) {
    if (error?.hint === "batch_counts_invalid")
      return { ok: false, fieldErrors: { hatchedCount: batchError(error) }, values };
    return { ok: false, message: error ? batchError(error) : batchError({}), values };
  }

  revalidatePath(`/ninhadas/${batchId}`);
  revalidatePath(`/chocadeiras/${(data as { incubator_id: string }).incubator_id}`);
  revalidatePath("/ninhadas");
  return { ok: true, message: "Ninhada encerrada. Resultado guardado no histórico." };
}

export async function cancelBatch(batchId: string, notes: string): Promise<FormState> {
  const { supabase } = await getSession();
  const { data, error } = await supabase.rpc("cancel_batch", { p_batch_id: batchId, p_notes: notes || null }).single();
  if (error || !data) return { ok: false, message: error ? batchError(error) : batchError({}) };
  revalidatePath(`/ninhadas/${batchId}`);
  revalidatePath(`/chocadeiras/${(data as { incubator_id: string }).incubator_id}`);
  revalidatePath("/ninhadas");
  return { ok: true, message: "Ninhada cancelada." };
}

export async function reopenBatch(batchId: string): Promise<FormState> {
  const { supabase } = await getSession();
  const { data, error } = await supabase.rpc("reopen_batch", { p_batch_id: batchId }).single();
  if (error || !data) return { ok: false, message: error ? batchError(error) : batchError({}) };
  revalidatePath(`/ninhadas/${batchId}`);
  revalidatePath(`/chocadeiras/${(data as { incubator_id: string }).incubator_id}`);
  revalidatePath("/ninhadas");
  return { ok: true, message: "Ninhada reaberta." };
}

export async function deleteBatch(batchId: string, incubatorId: string): Promise<FormState> {
  const { supabase } = await getSession();
  const { error } = await supabase.rpc("delete_batch", { p_batch_id: batchId });
  if (error) return { ok: false, message: batchError(error) };
  revalidatePath(`/chocadeiras/${incubatorId}`);
  revalidatePath("/ninhadas");
  redirect(`/chocadeiras/${incubatorId}`);
}

/** Marca ou desmarca uma tarefa do calendário. */
export async function toggleBatchTask(batchId: string, day: number, taskKey: string, done: boolean): Promise<FormState> {
  const { supabase } = await getSession();
  const { error } = await supabase.rpc("set_batch_check", {
    p_batch_id: batchId,
    p_day: day,
    p_task_key: taskKey,
    p_done: done,
  });
  if (error) return { ok: false, message: batchError(error) };
  revalidatePath(`/ninhadas/${batchId}`);
  return { ok: true };
}

/** Ajusta os limites de alarme da chocadeira para a fase (incubação ou nascimento). */
export async function applyPhaseAlarms(batchId: string, phase: "incubacao" | "nascimento"): Promise<FormState> {
  const { supabase } = await getSession();
  const { data: batch } = await supabase.from("batches").select("incubator_id, species").eq("id", batchId).maybeSingle();
  if (!batch) return { ok: false, message: "Ninhada não encontrada." };
  const sp = getSpecies((batch as { species: string }).species);
  const incubatorId = (batch as { incubator_id: string }).incubator_id;
  const error = await applyRange(supabase, incubatorId, phase === "nascimento" ? sp.hatch : sp.incubation, `${sp.id}-${phase}`);
  if (error) {
    return {
      ok: false,
      message: error.code === "42501" ? "Você não tem permissão para mudar os limites." : "Não foi possível mudar os limites.",
    };
  }
  revalidatePath(`/ninhadas/${batchId}`);
  revalidatePath(`/chocadeiras/${incubatorId}`);
  return { ok: true, message: "Limites de alarme atualizados." };
}
