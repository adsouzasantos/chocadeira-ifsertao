import { Activity, BellRing, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { Wave } from "@/components/brand/decor";
import { BrandLogo, INSTITUTION, Logo, PROJECT_NAME } from "@/components/brand/logo";

const highlights = [
  { icon: Activity, text: "Temperatura, umidade e nível de água acompanhados de perto" },
  { icon: BellRing, text: "Alarmes quando algo sai da faixa, mesmo longe da chocadeira" },
  { icon: ShieldCheck, text: "Seus dados visíveis apenas para você e sua equipe" },
];

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      <aside className="relative hidden flex-col overflow-hidden bg-brand-800 text-white lg:flex">
        <div className="relative z-10 flex flex-1 flex-col px-10 pt-10">
          <Link href="/" aria-label="ChocaBeca, página inicial" className="w-fit">
            <BrandLogo className="w-40" />
          </Link>
          <p className="mt-8 text-sm font-bold tracking-wide text-leaf-300 uppercase">
            Projeto de extensão · {INSTITUTION}
          </p>
          <h2 className="mt-2 max-w-md text-2xl leading-snug font-extrabold">{PROJECT_NAME}</h2>
          <ul className="mt-7 max-w-md space-y-3.5">
            {highlights.map(({ icon: Icon, text }) => (
              <li key={text} className="flex items-start gap-3 text-brand-50">
                <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full bg-white/12">
                  <Icon aria-hidden className="size-4.5" />
                </span>
                <span className="pt-1 text-[0.9375rem]">{text}</span>
              </li>
            ))}
          </ul>
        </div>
        <div className="relative mt-6">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/ilustracoes/galinha-e-pintinhos.svg"
            alt=""
            width={400}
            height={300}
            className="relative z-10 mx-auto -mb-4 h-auto w-[22rem]"
          />
          <Wave tone="brand" className="h-24 opacity-60" />
        </div>
      </aside>

      <main className="flex flex-col px-5 py-8 sm:px-10">
        <div className="lg:hidden">
          <Link href="/" aria-label="ChocaBeca, página inicial" className="inline-block">
            <Logo />
          </Link>
        </div>
        <div className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center py-10">{children}</div>
        <p className="text-center text-xs text-text-muted">
          ChocaBeca · Projeto de extensão do {INSTITUTION} ·{" "}
          <Link href="/" className="text-link underline-offset-4 hover:underline">
            Conheça o projeto
          </Link>
        </p>
      </main>
    </div>
  );
}
