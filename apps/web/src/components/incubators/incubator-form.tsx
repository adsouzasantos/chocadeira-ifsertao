"use client";

import { useActionState } from "react";
import { Alert } from "@/components/ui/alert";
import { ButtonLink } from "@/components/ui/button";
import { Field, Input, Textarea } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";
import { initialFormState, type FormState, type Incubator } from "@/lib/types";

type Action = (prev: FormState, formData: FormData) => Promise<FormState>;

export function IncubatorForm({
  action,
  incubator,
  cancelHref,
  submitLabel,
  withDevice = false,
}: {
  action: Action;
  incubator?: Incubator;
  cancelHref: string;
  submitLabel: string;
  /** Mostra os campos do ESP32 (usado no cadastro de uma nova chocadeira). */
  withDevice?: boolean;
}) {
  const [state, formAction] = useActionState(action, initialFormState);
  const e = state.fieldErrors ?? {};
  // Após um erro, mantém o que o usuário digitou; senão, mostra os dados salvos
  const v = state.values ?? {
    name: incubator?.name ?? "",
    code: incubator?.code ?? "",
    model: incubator?.model ?? "",
    eggCapacity: incubator?.egg_capacity?.toString() ?? "",
    description: incubator?.description ?? "",
    deviceKey: "",
    deviceLabel: "",
  };

  return (
    <form action={formAction} className="space-y-5" noValidate>
      {state.message && <Alert tone="error">{state.message}</Alert>}

      <div className="grid gap-5 sm:grid-cols-[2fr_1fr]">
        <Field id="name" label="Nome" error={e.name} hint="Como você chama esta chocadeira. Ex.: Chocadeira do galpão.">
          <Input id="name" name="name" required maxLength={80} defaultValue={v.name} invalid={!!e.name} />
        </Field>
        <Field id="code" label="Identificação" error={e.code} hint="Código curto e único. Ex.: CHOC-01.">
          <Input
            id="code"
            name="code"
            required
            maxLength={32}
            autoCapitalize="characters"
            defaultValue={v.code}
            invalid={!!e.code}
            className="uppercase"
          />
        </Field>
      </div>

      <div className="grid gap-5 sm:grid-cols-[2fr_1fr]">
        <Field id="model" label="Modelo ou tipo" optional error={e.model} hint="Ex.: comercial adaptada, artesanal.">
          <Input id="model" name="model" maxLength={80} defaultValue={v.model} invalid={!!e.model} />
        </Field>
        <Field id="eggCapacity" label="Capacidade (ovos)" optional error={e.eggCapacity}>
          <Input
            id="eggCapacity"
            name="eggCapacity"
            type="number"
            inputMode="numeric"
            min={1}
            max={10000}
            step={1}
            defaultValue={v.eggCapacity}
            invalid={!!e.eggCapacity}
          />
        </Field>
      </div>

      <Field id="description" label="Descrição" optional error={e.description}>
        <Textarea
          id="description"
          name="description"
          maxLength={1000}
          rows={4}
          defaultValue={v.description}
          invalid={!!e.description}
        />
      </Field>

      {withDevice && <DeviceFields values={v} errors={e} />}

      <div className="flex flex-col-reverse gap-2 border-t border-border pt-5 sm:flex-row sm:justify-end">
        <ButtonLink href={cancelHref} variant="secondary">
          Cancelar
        </ButtonLink>
        <SubmitButton>{submitLabel}</SubmitButton>
      </div>
    </form>
  );
}

/** Campos do ESP32: o código vem gravado no firmware e impresso na etiqueta. */
export function DeviceFields({
  values,
  errors,
}: {
  values: Record<string, string | undefined>;
  errors: Record<string, string | undefined>;
}) {
  return (
    <fieldset className="space-y-5 rounded-lg border border-border bg-cream-50 p-4">
      <legend className="px-1 text-sm font-semibold text-ink-900">Dispositivo de instrumentação (ESP32)</legend>
      <p className="text-sm text-text-muted">
        Cada ESP32 já vem com o seu código gravado, o mesmo da etiqueta da chocadeira. Ele também aparece no monitor
        serial ao ligar a placa.
      </p>
      <div className="grid gap-5 sm:grid-cols-[3fr_2fr]">
        <Field
          id="deviceKey"
          label="Código do dispositivo"
          error={errors.deviceKey}
          hint="Ex.: chc-b8715a7e52fd. Letras, números e hífen."
        >
          <Input
            id="deviceKey"
            name="deviceKey"
            required
            maxLength={40}
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            defaultValue={values.deviceKey}
            invalid={!!errors.deviceKey}
            className="font-mono lowercase"
          />
        </Field>
        <Field id="deviceLabel" label="Nome do dispositivo" optional error={errors.deviceLabel} hint="Ex.: ESP32 do galpão.">
          <Input
            id="deviceLabel"
            name="deviceLabel"
            maxLength={80}
            defaultValue={values.deviceLabel}
            invalid={!!errors.deviceLabel}
          />
        </Field>
      </div>
    </fieldset>
  );
}
