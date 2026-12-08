import { z } from "zod";
import { SPECIES_IDS } from "../incubation";

const dateISO = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Informe a data.")
  .refine((v) => !Number.isNaN(Date.parse(v)), "Informe uma data válida.");

export const newBatchSchema = z.object({
  species: z.enum(SPECIES_IDS, { error: "Escolha a espécie." }),
  startedOn: dateISO,
  eggCount: z.coerce
    .number({ error: "Informe quantos ovos." })
    .int("Use um número inteiro.")
    .min(1, "Coloque pelo menos 1 ovo.")
    .max(10000, "Use no máximo 10.000 ovos."),
  label: z.string().trim().max(60, "Use no máximo 60 caracteres.").optional(),
  applyAlarms: z.boolean().optional(),
});
export type NewBatchInput = z.infer<typeof newBatchSchema>;

export const finishBatchSchema = z.object({
  hatchedCount: z.coerce
    .number({ error: "Informe quantos nasceram." })
    .int("Use um número inteiro.")
    .min(0, "Use 0 ou mais."),
  infertileCount: z.coerce.number().int("Use um número inteiro.").min(0, "Use 0 ou mais.").nullable(),
  notes: z.string().trim().max(1000, "Use no máximo 1.000 caracteres.").optional(),
});
