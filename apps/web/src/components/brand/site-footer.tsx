import { House, LayoutDashboard, LogIn, UserPlus } from "lucide-react";
import Link from "next/link";
import { FarmSilhouettes, LeafSprig } from "./decor";
import { BrandLogo, INSTITUTION, PROJECT_NAME } from "./logo";

const links = [
  { href: "/", label: "Início", icon: House },
  { href: "/painel", label: "Painel da chocadeira", icon: LayoutDashboard },
  { href: "/login", label: "Entrar", icon: LogIn },
  { href: "/cadastro", label: "Criar conta", icon: UserPlus },
];

export function SiteFooter() {
  const year = new Date().getFullYear();
  return (
    <footer className="relative overflow-hidden bg-brand-800 text-white">
      <div className="relative z-10 mx-auto grid max-w-6xl gap-10 px-5 pt-12 pb-28 sm:px-8 md:grid-cols-[auto_1fr] lg:grid-cols-[auto_1.1fr_0.9fr_1fr]">
        <div className="flex items-center gap-6 lg:border-r lg:border-white/15 lg:pr-8">
          <BrandLogo className="w-36" />
        </div>

        <div>
          <p className="text-lg font-bold">Tecnologia, conhecimento e bem-estar animal.</p>
          <p className="mt-3 text-sm leading-relaxed text-brand-100">
            A ChocaBeca é a marca do projeto de extensão <strong className="text-white">“{PROJECT_NAME}”</strong>,
            do {INSTITUTION}, vinculado ao Edital nº 11/2026 (PROAF).
          </p>
        </div>

        <nav aria-label="Links rápidos" className="lg:border-l lg:border-white/15 lg:pl-8">
          <h2 className="text-base font-bold">Links rápidos</h2>
          <ul className="mt-3 space-y-2">
            {links.map(({ href, label, icon: Icon }) => (
              <li key={href}>
                <Link href={href} className="inline-flex items-center gap-2.5 text-sm text-brand-50 hover:text-white hover:underline">
                  <Icon aria-hidden className="size-4" />
                  {label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        <div className="flex flex-col justify-center lg:border-l lg:border-white/15 lg:pl-8">
          <p className="-rotate-3 font-[family-name:var(--font-script)] text-[1.75rem] leading-tight text-white">
            ChocaBeca, conectando tecnologia à vida no campo!
          </p>
          <svg aria-hidden viewBox="0 0 200 16" className="mt-1 h-3 w-48 -rotate-3 text-leaf-300">
            <path d="M4 12 C60 2 130 2 196 8" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" />
          </svg>
        </div>
      </div>

      <FarmSilhouettes className="bottom-[3.05rem]" />
      <LeafSprig className="absolute bottom-[3rem] left-1 z-10 w-16 sm:w-20" />
      <LeafSprig className="absolute right-1 bottom-[3rem] z-10 w-16 -scale-x-100 sm:w-20" />

      <div className="relative z-10 border-t border-white/10 bg-brand-900/60 px-5 py-4 text-center text-xs text-brand-100">
        © {year} ChocaBeca · Projeto de extensão do {INSTITUTION}
      </div>
    </footer>
  );
}
