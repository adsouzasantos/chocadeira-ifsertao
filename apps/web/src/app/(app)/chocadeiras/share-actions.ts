"use server";

import { revalidatePath } from "next/cache";
import { getSession } from "@/lib/session";
import type { FormState } from "@/lib/types";

const VALIDITY_HOURS: Record<string, number | null> = {
  "1d": 24,
  "7d": 24 * 7,
  "30d": 24 * 30,
  sempre: null,
};

/** Gera um link de visitante (somente leitura) para a chocadeira. */
export async function createShare(incubatorId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const label = String(formData.get("label") ?? "").trim();
  const validity = String(formData.get("validity") ?? "7d");
  const values = { label, validity };

  if (label.length > 60) return { ok: false, fieldErrors: { label: "Use no máximo 60 caracteres." }, values };
  if (!(validity in VALIDITY_HOURS)) return { ok: false, fieldErrors: { validity: "Escolha a validade." }, values };

  const { supabase } = await getSession();
  const { error } = await supabase.rpc("create_incubator_share", {
    p_incubator_id: incubatorId,
    p_label: label || null,
    p_valid_hours: VALIDITY_HOURS[validity],
  });

  if (error) {
    if (error.code === "42501") return { ok: false, message: "Você não tem permissão para compartilhar esta chocadeira.", values };
    if (error.hint === "share_limit")
      return { ok: false, message: "Esta chocadeira já tem 20 links ativos. Desative algum antes de criar outro.", values };
    return { ok: false, message: "Não foi possível gerar o link. Tente novamente em instantes.", values };
  }

  revalidatePath(`/chocadeiras/${incubatorId}`);
  return { ok: true, message: "Link criado. Copie e envie para quem vai acompanhar." };
}

/** Desativa um link: quem tinha o endereço perde o acesso na hora. */
export async function revokeShare(shareId: string, incubatorId: string): Promise<FormState> {
  const { supabase } = await getSession();
  const { error } = await supabase.rpc("revoke_incubator_share", { p_share_id: shareId });
  if (error) {
    return {
      ok: false,
      message:
        error.code === "42501" ? "Você não tem permissão para desativar este link." : "Não foi possível desativar o link.",
    };
  }
  revalidatePath(`/chocadeiras/${incubatorId}`);
  return { ok: true, message: "Link desativado." };
}
