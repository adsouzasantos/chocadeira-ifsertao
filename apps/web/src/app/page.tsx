import {
  ArrowRight,
  BellRing,
  ChartLine,
  Cpu,
  Droplets,
  GraduationCap,
  HandHeart,
  LayoutDashboard,
  Sprout,
  Thermometer,
  Waves,
  Wifi,
} from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { IconBadge, LeafSprig, Wave } from "@/components/brand/decor";
import { BrandLogo, HenMark, INSTITUTION, PROJECT_NAME } from "@/components/brand/logo";
import { SiteFooter } from "@/components/brand/site-footer";
import { ButtonLink } from "@/components/ui/button";

export const metadata: Metadata = {
  title: { absolute: "ChocaBeca · Chocadeira Automatizada | Projeto de extensão IFSertãoPB" },
};

const heroPoints = [
  { icon: Thermometer, text: "Temperatura acompanhada em tempo real" },
  { icon: Droplets, text: "Controle ativo de umidade" },
  { icon: Waves, text: "Nível de água do umidificador" },
  { icon: BellRing, text: "Alarmes quando algo sai da faixa" },
];

const features = [
  {
    icon: Thermometer,
    title: "Temperatura certa",
    text: "O sensor mede o ar dentro da chocadeira e o painel mostra a leitura e o histórico.",
  },
  {
    icon: Droplets,
    title: "Umidade ideal",
    text: "Acompanhe a umidade durante toda a incubação e na fase final de eclosão.",
  },
  {
    icon: Waves,
    title: "Água no nível",
    text: "Um sensor indica quando o reservatório de água está baixo, antes de faltar.",
  },
];

const steps = [
  {
    icon: Cpu,
    title: "Sensores na chocadeira",
    text: "Um ESP32 lê temperatura, umidade e nível de água continuamente.",
  },
  {
    icon: Wifi,
    title: "Wi-Fi pelo celular",
    text: "A chocadeira cria sua própria rede para configurar a internet, sem computador.",
  },
  {
    icon: ChartLine,
    title: "Painel e alarmes",
    text: "Os dados chegam ao painel e você recebe avisos quando algo precisa de atenção.",
  },
];

const pillars = [
  { icon: GraduationCap, label: "Projeto de extensão" },
  { icon: HandHeart, label: "Tecnologia social" },
  { icon: Sprout, label: "Avicultura familiar no semiárido" },
];

export default function Home() {
  return (
    <div className="flex min-h-dvh flex-col bg-cream-50">
      {/* Topo */}
      <header className="mx-auto flex w-full max-w-6xl items-center justify-between gap-4 px-5 py-4 sm:px-8">
        <Link href="/" className="flex items-center gap-2 text-brand-700" aria-label="ChocaBeca, página inicial">
          <HenMark className="h-7" />
          <span className="text-xl leading-none font-extrabold">ChocaBeca</span>
        </Link>
        <nav aria-label="Acesso" className="flex items-center gap-2">
          <span className="hidden sm:block">
            <ButtonLink href="/login" variant="ghost">
              Entrar
            </ButtonLink>
          </span>
          <ButtonLink href="/painel">
            Acessar painel
            <ArrowRight aria-hidden className="size-4" />
          </ButtonLink>
        </nav>
      </header>

      <main className="flex-1">
        {/* Destaque */}
        <section className="px-3 sm:px-5">
          <div className="relative mx-auto max-w-6xl overflow-hidden rounded-[2rem] bg-gradient-to-b from-cream-100 to-cream-200/70 shadow-[0_1px_0_var(--color-cream-300)]">
            <div className="relative z-10 grid items-center gap-8 px-6 pt-8 pb-24 sm:px-10 lg:grid-cols-[1fr_1.05fr] lg:gap-6 lg:pt-12 lg:pb-28">
              <div>
                <p className="inline-flex items-center gap-2 rounded-full bg-brand-700 px-3.5 py-1.5 text-sm font-bold text-white">
                  <GraduationCap aria-hidden className="size-4" />
                  Projeto de extensão · {INSTITUTION}
                </p>
                <BrandLogo priority className="mt-6 w-52 sm:w-64" />
                <p className="mt-4 text-xl font-semibold text-brand-700 italic sm:text-2xl">
                  Inovação e tecnologia para a avicultura familiar
                </p>
                <h1 className="mt-5 max-w-xl text-[1.35rem] leading-snug font-extrabold text-text sm:text-[1.6rem]">
                  {PROJECT_NAME}
                </h1>
                <p className="mt-3 max-w-xl text-[0.98rem] leading-relaxed text-text-muted">
                  Uma chocadeira mais precisa e acessível, com controle de umidade e monitoramento pela internet, pensada
                  para quem cria aves no semiárido.
                </p>
                <div className="mt-6 flex flex-wrap gap-3">
                  <ButtonLink href="/painel">
                    <LayoutDashboard aria-hidden className="size-4.5" />
                    Acessar o painel
                  </ButtonLink>
                  <ButtonLink href="#projeto" variant="secondary">
                    Conhecer o projeto
                  </ButtonLink>
                </div>
              </div>

              <div className="relative">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/ilustracoes/chocadeira-no-sitio.svg"
                  alt="Ilustração de uma chocadeira verde em um sítio, com galinha, pintinhos e um cesto de ovos"
                  width={900}
                  height={600}
                  fetchPriority="high"
                  className="h-auto w-full"
                />
                <ul className="mt-4 grid gap-2.5 sm:grid-cols-2">
                  {heroPoints.map(({ icon: Icon, text }) => (
                    <li key={text} className="flex items-center gap-3 text-[0.95rem] font-semibold text-text">
                      <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-brand-600 text-white">
                        <Icon aria-hidden className="size-4.5" />
                      </span>
                      {text}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
            <Wave className="h-20" />
          </div>
        </section>

        {/* Recursos */}
        <section aria-labelledby="recursos" className="mx-auto max-w-6xl px-5 py-14 sm:px-8">
          <h2 id="recursos" className="sr-only">
            O que a plataforma acompanha
          </h2>
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {features.map(({ icon, title, text }) => (
              <article
                key={title}
                className="relative overflow-hidden rounded-[var(--radius-card)] border border-cream-300 bg-cream-100 px-5 pt-6 pb-16 shadow-sm"
              >
                <div className="flex items-start gap-4">
                  <IconBadge icon={icon} />
                  <div>
                    <h3 className="text-lg font-extrabold text-brand-800">{title}</h3>
                    <p className="mt-1 text-sm leading-relaxed text-text-muted">{text}</p>
                  </div>
                </div>
                <Wave />
              </article>
            ))}
            <article className="relative flex flex-col justify-between overflow-hidden rounded-[var(--radius-card)] bg-brand-800 px-5 py-6 text-white shadow-sm">
              <div className="flex items-start gap-4">
                <span className="flex size-14 shrink-0 items-center justify-center rounded-xl border-2 border-white/80">
                  <ChartLine aria-hidden className="size-7" />
                </span>
                <div>
                  <h3 className="text-lg font-extrabold">Monitoramento em tempo real</h3>
                  <p className="mt-1 text-sm leading-relaxed text-brand-100">
                    Acompanhe sua chocadeira de onde estiver, pelo celular ou computador.
                  </p>
                </div>
              </div>
              <Link
                href="/painel"
                className="mt-5 inline-flex h-11 items-center justify-center gap-2 rounded-full border-2 border-white/90 px-5 text-[0.95rem] font-bold hover:bg-white hover:text-brand-800"
              >
                Acessar painel
                <ArrowRight aria-hidden className="size-4" />
              </Link>
            </article>
          </div>
        </section>

        {/* Sobre o projeto de extensão */}
        <section id="projeto" aria-labelledby="sobre" className="scroll-mt-6 bg-leaf-50">
          <div className="relative mx-auto grid max-w-6xl items-center gap-10 px-5 py-16 sm:px-8 lg:grid-cols-[0.9fr_1.1fr]">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/ilustracoes/galinha-e-pintinhos.svg"
              alt="Ilustração de uma galinha no ninho, com ovos e pintinhos"
              width={400}
              height={300}
              loading="lazy"
              className="mx-auto h-auto w-full max-w-md"
            />
            <div>
              <p className="text-sm font-bold tracking-wide text-brand-700 uppercase">Sobre o projeto de extensão</p>
              <h2 id="sobre" className="mt-2 text-2xl leading-snug font-extrabold text-text sm:text-[1.75rem]">
                Chocadeira Automatizada: tecnologia social no fortalecimento da avicultura familiar no semiárido
              </h2>
              <div className="mt-4 space-y-3 text-[0.98rem] leading-relaxed text-ink-700">
                <p>
                  A <strong>ChocaBeca</strong> é a identidade do projeto de extensão do {INSTITUTION}, vinculado ao
                  Edital nº 11/2026 (PROAF) e voltado à avicultura familiar no semiárido paraibano e cearense.
                </p>
                <p>
                  Partimos da engenharia reversa de uma chocadeira comercial convencional e melhoramos o controle de
                  umidade: um controlador duplo de temperatura e umidade e um umidificador ativo substituem o termostato
                  simples e a bacia de água.
                </p>
                <p>
                  Uma camada de instrumentação com ESP32 envia as leituras para esta plataforma, que mostra tudo em tempo
                  real e avisa quando a temperatura, a umidade ou a água saem do esperado.
                </p>
              </div>
              <ul className="mt-6 flex flex-wrap gap-2.5">
                {pillars.map(({ icon: Icon, label }) => (
                  <li
                    key={label}
                    className="inline-flex items-center gap-2 rounded-full border border-leaf-300 bg-white px-3.5 py-1.5 text-sm font-semibold text-brand-800"
                  >
                    <Icon aria-hidden className="size-4 text-brand-600" />
                    {label}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        {/* Como funciona */}
        <section aria-labelledby="como-funciona" className="relative mx-auto max-w-6xl px-5 py-16 sm:px-8">
          <h2 id="como-funciona" className="text-center text-2xl font-extrabold text-text sm:text-[1.75rem]">
            Como funciona
          </h2>
          <ol className="mt-10 grid gap-8 md:grid-cols-3">
            {steps.map(({ icon, title, text }, i) => (
              <li key={title} className="relative text-center">
                <div className="relative mx-auto w-fit">
                  <IconBadge icon={icon} className="size-16" />
                  <span className="absolute -top-1 -right-2 flex size-7 items-center justify-center rounded-full bg-leaf-300 text-sm font-extrabold text-brand-900">
                    {i + 1}
                  </span>
                </div>
                <h3 className="mt-4 text-lg font-extrabold text-brand-800">{title}</h3>
                <p className="mx-auto mt-1 max-w-xs text-sm leading-relaxed text-text-muted">{text}</p>
              </li>
            ))}
          </ol>
          <LeafSprig className="absolute top-8 -left-6 hidden w-24 opacity-70 lg:block" />
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
