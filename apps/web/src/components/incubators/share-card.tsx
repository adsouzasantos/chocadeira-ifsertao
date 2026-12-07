"use client";

import { Check, Copy, ExternalLink, Link2, Link2Off, Share2, UsersRound } from "lucide-react";
import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import { createShare, revokeShare } from "@/app/(app)/chocadeiras/share-actions";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Field, Input } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";
import { formatDateTime, timeAgo } from "@/lib/instrumentation";
import { initialFormState, type IncubatorShare } from "@/lib/types";
import { cn } from "@/lib/utils";

const VALIDITY = [
  { value: "1d", label: "1 dia" },
  { value: "7d", label: "7 dias" },
  { value: "30d", label: "30 dias" },
  { value: "sempre", label: "Sem prazo" },
];

function WhatsAppIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden className={className} fill="currentColor">
      <path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm0 18.2a8.2 8.2 0 0 1-4.2-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2Zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8-.2-.1-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.2-.4.2-.4.7-1.3.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.8 11.9 11.9 0 0 0 4.6 4c1.7.7 2.4.8 3.2.7a2.8 2.8 0 0 0 1.8-1.3 2.3 2.3 0 0 0 .2-1.3c0-.2-.2-.2-.4-.3Z" />
    </svg>
  );
}

function ShareRow({
  share,
  url,
  incubatorName,
  now,
  highlight,
}: {
  share: IncubatorShare;
  url: string;
  incubatorName: string;
  now: number;
  highlight: boolean;
}) {
  const [copied, setCopied] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [canNativeShare, setCanNativeShare] = useState(false);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => setCanNativeShare(typeof navigator !== "undefined" && "share" in navigator), []);

  const message = `Acompanhe ao vivo a chocadeira "${incubatorName}" pela ChocaBeca: ${url}`;

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      inputRef.current?.select();
      document.execCommand?.("copy");
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  }

  async function nativeShare() {
    try {
      await navigator.share({ title: `Chocadeira ${incubatorName}`, text: message, url });
    } catch {
      /* compartilhamento cancelado pelo usuário */
    }
  }

  function revoke() {
    setError(null);
    startTransition(async () => {
      const r = await revokeShare(share.id, share.incubator_id);
      if (!r.ok) setError(r.message ?? "Não foi possível desativar o link.");
    });
  }

  return (
    <li
      className={cn(
        "rounded-xl border p-4 transition-colors",
        highlight ? "border-brand-400 bg-brand-50" : "border-border bg-white",
      )}
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <p className="font-bold text-text">{share.label ?? "Link sem nome"}</p>
        <p className="text-xs text-text-muted">
          {share.expires_at ? `Vale até ${formatDateTime(share.expires_at)}` : "Sem prazo de validade"}
          {" · "}
          {share.last_viewed_at ? `último acesso ${timeAgo(share.last_viewed_at, now)}` : "ainda não foi aberto"}
        </p>
      </div>

      <div className="mt-3 flex gap-2">
        <label htmlFor={`link-${share.id}`} className="sr-only">
          Endereço do link
        </label>
        <input
          ref={inputRef}
          id={`link-${share.id}`}
          readOnly
          value={url}
          onFocus={(e) => e.currentTarget.select()}
          className="h-10 min-w-0 flex-1 rounded-lg border border-border-strong bg-cream-50 px-3 font-mono text-xs text-ink-700"
        />
        <Button size="sm" className="h-10" onClick={copy} aria-live="polite">
          {copied ? <Check aria-hidden className="size-4" /> : <Copy aria-hidden className="size-4" />}
          {copied ? "Copiado" : "Copiar"}
        </Button>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        {canNativeShare && (
          <Button size="sm" variant="secondary" onClick={nativeShare}>
            <Share2 aria-hidden className="size-4" />
            Enviar
          </Button>
        )}
        <a
          href={`https://wa.me/?text=${encodeURIComponent(message)}`}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex h-9 items-center gap-2 rounded-lg border border-border-strong bg-surface-raised px-3 text-sm font-medium text-brand-800 hover:bg-cream-200"
        >
          <WhatsAppIcon className="size-4 text-[#1a9e4b]" />
          WhatsApp
        </a>
        <a
          href={url}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex h-9 items-center gap-2 rounded-lg px-3 text-sm font-medium text-brand-800 hover:bg-brand-50"
        >
          <ExternalLink aria-hidden className="size-4" />
          Ver como visitante
        </a>
        <span className="flex-1" />
        {confirming ? (
          <span className="flex items-center gap-2">
            <span className="text-sm text-text-muted">Desativar este link?</span>
            <Button size="sm" variant="danger" onClick={revoke} disabled={pending}>
              {pending ? "Desativando…" : "Sim, desativar"}
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setConfirming(false)} disabled={pending}>
              Cancelar
            </Button>
          </span>
        ) : (
          <button
            type="button"
            onClick={() => setConfirming(true)}
            className="inline-flex h-9 items-center gap-2 rounded-lg px-3 text-sm font-medium text-alert-700 hover:bg-alert-50"
          >
            <Link2Off aria-hidden className="size-4" />
            Desativar
          </button>
        )}
      </div>
      {error && <p className="mt-2 text-sm text-alarm-critical-text">{error}</p>}
    </li>
  );
}

/** Links de visitante: alguém acompanha a chocadeira sem conta e sem poder alterar nada. */
export function ShareCard({
  incubatorId,
  incubatorName,
  shares,
}: {
  incubatorId: string;
  incubatorName: string;
  shares: IncubatorShare[];
}) {
  const [state, formAction] = useActionState(createShare.bind(null, incubatorId), initialFormState);
  const [origin, setOrigin] = useState("");
  const [now, setNow] = useState(() => Date.now());
  const [newest, setNewest] = useState<string | null>(null);
  const known = useRef(new Set(shares.map((s) => s.id)));
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    setOrigin(window.location.origin);
    const t = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(t);
  }, []);

  // Destaca o link recém-criado e limpa o formulário
  useEffect(() => {
    const fresh = shares.find((s) => !known.current.has(s.id));
    if (fresh) {
      setNewest(fresh.id);
      formRef.current?.reset();
    }
    known.current = new Set(shares.map((s) => s.id));
  }, [shares]);

  const e = state.fieldErrors ?? {};

  return (
    <Card id="compartilhar" className="mt-6 scroll-mt-20">
      <CardHeader
        icon={<UsersRound aria-hidden className="size-5" />}
        title="Compartilhar com visitantes"
        description="Mande um link para um amigo ou familiar acompanhar esta chocadeira ao vivo, sem precisar criar conta."
      />
      <CardBody className="space-y-5">
        <p className="rounded-lg bg-leaf-50 px-3.5 py-3 text-sm leading-relaxed text-ink-700">
          Quem abrir o link vê temperatura, umidade, nível de água, histórico e alarmes desta chocadeira.{" "}
          <strong>Não vê o código do ESP32, suas outras chocadeiras nem seus dados, e não consegue alterar nada.</strong>{" "}
          Você pode desativar o link quando quiser.
        </p>

        {shares.length > 0 && (
          <ul className="space-y-3" aria-label="Links ativos">
            {shares.map((s) => (
              <ShareRow
                key={s.id}
                share={s}
                url={`${origin}/ver/${s.token}`}
                incubatorName={incubatorName}
                now={now}
                highlight={s.id === newest}
              />
            ))}
          </ul>
        )}

        <form ref={formRef} action={formAction} className="rounded-xl border border-dashed border-border-strong p-4" noValidate>
          <p className="mb-3 flex items-center gap-2 text-sm font-bold text-text">
            <Link2 aria-hidden className="size-4 text-brand-600" />
            {shares.length > 0 ? "Gerar outro link" : "Gerar link de visitante"}
          </p>
          <div className="grid gap-4 sm:grid-cols-[1fr_auto_auto] sm:items-end">
            <Field id="share-label" label="Para quem é (opcional)" error={e.label}>
              <Input
                id="share-label"
                name="label"
                maxLength={60}
                placeholder="Ex.: Família, Vizinho, Professor"
                defaultValue={state.ok ? "" : state.values?.label}
                invalid={Boolean(e.label)}
                autoComplete="off"
              />
            </Field>
            <Field id="share-validity" label="Validade" error={e.validity}>
              <select
                id="share-validity"
                name="validity"
                defaultValue={state.values?.validity ?? "7d"}
                className="block h-11 w-full rounded-lg border border-border-strong bg-white px-3 text-[0.9375rem] text-text focus:border-brand-500 focus:ring-3 focus:ring-brand-500/25 focus:outline-none sm:w-36"
              >
                {VALIDITY.map((v) => (
                  <option key={v.value} value={v.value}>
                    {v.label}
                  </option>
                ))}
              </select>
            </Field>
            <SubmitButton pendingText="Gerando…">Gerar link</SubmitButton>
          </div>
          {state.message && (
            <div className="mt-4">
              <Alert tone={state.ok ? "success" : "error"}>{state.message}</Alert>
            </div>
          )}
        </form>
      </CardBody>
    </Card>
  );
}
