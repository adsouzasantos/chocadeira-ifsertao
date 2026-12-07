import { ButtonLink } from "@/components/ui/button";

export default function NotFound() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center bg-cream-50 px-6 text-center">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/ilustracoes/galinha-e-pintinhos.svg"
        alt=""
        width={400}
        height={300}
        className="h-auto w-72"
      />
      <h1 className="mt-4 text-2xl font-extrabold">Página não encontrada</h1>
      <p className="mt-1 max-w-sm text-[0.95rem] text-text-muted">
        O endereço pode ter sido digitado incorretamente ou o item foi removido.
      </p>
      <div className="mt-6 flex flex-wrap justify-center gap-3">
        <ButtonLink href="/painel">Voltar ao painel</ButtonLink>
        <ButtonLink href="/" variant="secondary">
          Página inicial
        </ButtonLink>
      </div>
    </main>
  );
}
