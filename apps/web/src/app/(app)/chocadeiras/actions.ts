"use server";

import { fieldErrorsFrom, incubatorInputSchema, newIncubatorInputSchema } from "@chocadeira/shared";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/session";
import type { FormState } from "@/lib/types";

const FIELDS = ["name", "code", "model", "eggCapacity", "description"] as const;
const NEW_FIELDS = [...FIELDS, "deviceKey", "deviceLabel"] as const;

function readForm(formData: FormData, fields: readonly string[] = FIELDS) {
  const values: Record<string, string> = {};
  for (const key of fields) {
    const v = formData.get(key);
    values[key] = typeof v === "string" ? v : "";
  }
  return values;
}

function dbErrorMessage(error: { code?: string; message?: string; hint?: string | null }): Pick<FormState, "message" | "fieldErrors"> {
  if (error.code === "23505" && error.message?.includes("devices_device_key_key")) {
    return { fieldErrors: { deviceKey: "Este código já está cadastrado em outra chocadeira. Confira o código do ESP32." } };
  }
  if (error.code === "23505") return { fieldErrors: { code: "Já existe uma chocadeira com esta identificação." } };
  if (error.hint === "device_key_invalid") return { fieldErrors: { deviceKey: "Código do dispositivo inválido." } };
  if (error.code === "42501") return { message: "Você não tem permissão para esta operação." };
  return { message: "Não foi possível salvar. Tente novamente em instantes." };
}

/**
 * Cadastra a chocadeira junto com o ESP32 que a acompanha. O código do
 * dispositivo vem gravado no firmware (DEVICE_KEY) e é informado aqui; o banco
 * cria os dois numa única transação.
 */
export async function createIncubator(_prev: FormState, formData: FormData): Promise<FormState> {
  const values = readForm(formData, NEW_FIELDS);
  const parsed = newIncubatorInputSchema.safeParse(values);
  if (!parsed.success) return { ok: false, fieldErrors: fieldErrorsFrom(parsed.error.issues), values };

  const { supabase, organizationId } = await getSession();
  if (!organizationId) return { ok: false, message: "Sua conta não está vinculada a uma organização.", values };

  const d = parsed.data;
  const { data, error } = await supabase.rpc("create_incubator_with_device", {
    p_organization_id: organizationId,
    p_name: d.name,
    p_code: d.code,
    p_device_key: d.deviceKey,
    p_model: d.model,
    p_egg_capacity: d.eggCapacity,
    p_description: d.description,
    p_device_label: d.deviceLabel,
  });

  if (error) return { ok: false, ...dbErrorMessage(error), values };

  revalidatePath("/chocadeiras");
  revalidatePath("/painel");
  redirect(`/chocadeiras/${data as string}?salvo=1`);
}

export async function updateIncubator(id: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const values = readForm(formData);
  const parsed = incubatorInputSchema.safeParse(values);
  if (!parsed.success) return { ok: false, fieldErrors: fieldErrorsFrom(parsed.error.issues), values };

  const { supabase } = await getSession();
  // O RLS garante que só membros com permissão alterem a chocadeira
  const { data, error } = await supabase
    .from("incubators")
    .update({
      name: parsed.data.name,
      code: parsed.data.code,
      model: parsed.data.model,
      egg_capacity: parsed.data.eggCapacity,
      description: parsed.data.description,
    })
    .eq("id", id)
    .select("id");

  if (error) return { ok: false, ...dbErrorMessage(error), values };
  if (!data?.length) return { ok: false, message: "Chocadeira não encontrada ou sem permissão de edição.", values };

  revalidatePath("/chocadeiras");
  revalidatePath(`/chocadeiras/${id}`);
  revalidatePath("/painel");
  redirect(`/chocadeiras/${id}?salvo=1`);
}

export async function deleteIncubator(id: string, _prev: FormState): Promise<FormState> {
  const { supabase } = await getSession();
  const { data, error } = await supabase.from("incubators").delete().eq("id", id).select("id");

  if (error) return { ok: false, ...dbErrorMessage(error) };
  if (!data?.length) return { ok: false, message: "Somente o proprietário pode excluir esta chocadeira." };

  revalidatePath("/chocadeiras");
  revalidatePath("/painel");
  redirect("/chocadeiras?excluida=1");
}
