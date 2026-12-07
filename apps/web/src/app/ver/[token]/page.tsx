import { Eye } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { cache } from "react";
import { HenMark, INSTITUTION } from "@/components/brand/logo";
import { SiteFooter } from "@/components/brand/site-footer";
import { SharedView } from "@/components/share/shared-view";
import { ButtonLink } from "@/components/ui/button";
import { formatDateTime } from "@/lib/instrumentation";
import { createClient } from "@/lib/supabase/server";
import type { SharedIncubator } from "@/lib/types";

export const dynamic = "force-dynamic";

const TOKEN = /^[0-9a-f]{64}$/;

/** Busca uma vez por requisição (metadados e página usam o mesmo resultado). */
const loadShared = cache(async (token: string) => {
  if (!TOKEN.test(token)) return null;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("shared_incubator", { p_token: token });
  if (error) return null;
  return data as SharedIncubator | null;
});

export async function generateMetadata({ params }: { params: Promise<{ token: string }> }): Promise<Metadata> {
  const shared = await loadShared((await params).token);
  return {
    title: shared ? `${shared.incubator.name} ao vivo` : "Link indisponível",
    description: "Acompanhe esta chocadeira em tempo real pela ChocaBeca, sem precisar de conta.",
    // O endereço é secreto: não indexar e não enviar o link a outros sites
    robots: { index: false, follow: false },
    referrer: "no-referrer",
  };
}

function TopBar() {
  return (
    <header className="bg-brand-800 text-white">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <Link href="/" className="flex items-center gap-2" aria-label="ChocaBeca, página inicial">
          <HenMark className="h-6" />
          <span className="text-lg leading-none font-extrabold">ChocaBeca</span>
        </Link>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-white/12 px-3 py-1 text-xs font-bold">
          <Eye aria-hidden className="size-3.5" />
          Visitante
        </span>
      </div>
    </header>
  );
}

export default async function SharedPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const shared = await loadShared(token);

  if (!shared) {
    return (
      <div className="flex min-h-dvh flex-col bg-cream-50">
        <TopBar />
        <main className="mx-auto flex max-w-md flex-1 flex-col items-center justify-center px-6 py-12 text-center">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/ilustracoes/galinha-e-pintinhos.svg" alt="" width={400} height={300} className="h-auto w-64" />
          <h1 className="mt-4 text-2xl font-extrabold">Link indisponível</h1>
          <p className="mt-2 text-[0.95rem] text-text-muted">
            O link pode ter sido desativado por quem compartilhou, ter passado do prazo ou estar incompleto. Peça um
            novo link a quem enviou.
          </p>
          <ButtonLink href="/" variant="secondary" className="mt-6">
            Conhecer a ChocaBeca
          </ButtonLink>
        </main>
        <SiteFooter />
      </div>
    );
  }

  const { incubator, share } = shared;

  return (
    <div className="flex min-h-dvh flex-col bg-cream-50">
      <TopBar />
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 lg:py-10">
        <div className="mb-6">
          <p className="text-sm font-bold tracking-wide text-brand-700 uppercase">Chocadeira compartilhada com você</p>
          <h1 className="mt-1 text-2xl font-extrabold tracking-tight sm:text-[1.9rem]">{incubator.name}</h1>
          <p className="mt-1 text-sm text-text-muted">
            {[incubator.model, incubator.egg_capacity ? `${incubator.egg_capacity} ovos` : null].filter(Boolean).join(" · ")}
            {(incubator.model || incubator.egg_capacity) && " · "}
            {share.expires_at ? `Link válido até ${formatDateTime(share.expires_at)}` : "Acompanhamento pela ChocaBeca"}
          </p>
        </div>
        <SharedView token={token} initial={shared} />
        <p className="mt-8 text-center text-xs text-text-muted">
          ChocaBeca · Projeto de extensão do {INSTITUTION} ·{" "}
          <Link href="/" className="text-link underline-offset-4 hover:underline">
            Conheça o projeto
          </Link>
        </p>
      </main>
      <SiteFooter />
    </div>
  );
}
