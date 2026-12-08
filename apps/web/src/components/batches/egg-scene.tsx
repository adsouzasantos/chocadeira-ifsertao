import { useId } from "react";

/**
 * O ovo "por dentro" no dia da incubação, no estilo dos apps de gestação:
 * câmara de ar, gema, rede de vasos e o embrião crescendo até o nascimento.
 *
 * `progress` vai de 0 (ovo recém-colocado) a 21 (nascimento), na escala da
 * galinha; as outras espécies são convertidas antes (embryoProgress).
 * Desenho original feito em código; as animações respeitam
 * "prefers-reduced-motion".
 */

const lerp = (a: number, b: number, t: number) => a + (b - a) * Math.min(1, Math.max(0, t));
const seg = (p: number, from: number, to: number) => Math.min(1, Math.max(0, (p - from) / (to - from)));

function mix(c1: string, c2: string, t: number) {
  const a = parseInt(c1.slice(1), 16);
  const b = parseInt(c2.slice(1), 16);
  const ch = (s: number) => Math.round(lerp((a >> s) & 255, (b >> s) & 255, t));
  return `#${((ch(16) << 16) | (ch(8) << 8) | ch(0)).toString(16).padStart(6, "0")}`;
}

const JAG = "l14 -9 l14 11 l14 -12 l14 10 l14 -11 l14 12 l14 -10 l14 11 l14 -12 l14 10 l14 -11 l14 12 l14 -10 l14 9 l14 -11 l14 10 l16 -1";
const EGG = "M120 24 C178 24 212 76 212 136 C212 214 172 284 120 284 C68 284 28 214 28 136 C28 76 62 24 120 24 Z";

// Rede de vasos: gerada uma vez, com sorteio fixo, em coordenadas de raio 1
function prng(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const VESSELS: { d: string; w: number }[] = (() => {
  const rnd = prng(20261208);
  const out: { d: string; w: number }[] = [];
  const branch = (x: number, y: number, ang: number, len: number, steps: number, w: number, depth: number) => {
    let d = `M${x.toFixed(3)} ${y.toFixed(3)}`;
    for (let i = 0; i < steps; i++) {
      ang += (rnd() - 0.5) * 0.7;
      const nx = x + Math.cos(ang) * (len / steps);
      const ny = y + Math.sin(ang) * (len / steps);
      const cx = (x + nx) / 2 + (rnd() - 0.5) * 0.05;
      const cy = (y + ny) / 2 + (rnd() - 0.5) * 0.05;
      d += ` Q${cx.toFixed(3)} ${cy.toFixed(3)} ${nx.toFixed(3)} ${ny.toFixed(3)}`;
      if (depth > 0 && i >= 1 && i <= steps - 2 && rnd() < 0.7) {
        branch(nx, ny, ang + (rnd() < 0.5 ? -1 : 1) * (0.5 + rnd() * 0.5), len * 0.42, 3, w * 0.6, depth - 1);
      }
      x = nx;
      y = ny;
    }
    out.push({ d, w });
  };
  const n = 9;
  for (let i = 0; i < n; i++) branch(0, 0, (i / n) * Math.PI * 2 + rnd() * 0.4, 1, 5, 2.2, 2);
  return out;
})();

interface Look {
  pink: number; // 1 = pele rosada (embrião), 0 = penugem amarela
  fuzz: number;
  eyeOpen: boolean;
  beakUp: number;
  head: number; // tamanho relativo da cabeça
  limbs: number;
}

/** Embrião enrolado de lado, de frente para a direita, em coordenadas locais (~120 x 100). */
function Curled({ look, heartClass }: { look: Look; heartClass: string }) {
  const body = mix("#ffd23f", "#f5b8a8", look.pink);
  const bodyDark = mix("#eaa400", "#de8f7f", look.pink);
  const wing = mix("#f6c21c", "#eea595", look.pink);
  const headR = 22 * look.head;
  return (
    <g>
      {/* corpo */}
      <ellipse cx={-6} cy={10} rx={48} ry={40} transform="rotate(-14 -6 10)" fill={body} stroke={bodyDark} strokeWidth={2} />
      {look.fuzz > 0 && (
        <ellipse
          cx={-6}
          cy={10}
          rx={51}
          ry={43}
          transform="rotate(-14 -6 10)"
          fill="none"
          stroke="#fff1a8"
          strokeWidth={3}
          strokeDasharray="2 4"
          strokeLinecap="round"
          opacity={look.fuzz}
        />
      )}
      {/* pontos de penas */}
      {look.pink > 0.25 && look.limbs > 0.5 &&
        [
          [-30, -6],
          [-18, -14],
          [-6, -18],
          [-36, 8],
          [-24, 2],
          [-12, -4],
          [-28, 20],
        ].map(([x, y], i) => <circle key={i} cx={x} cy={y} r={1.6} fill={bodyDark} opacity={0.6 * (1 - look.fuzz)} />)}
      {/* perna dobrada */}
      <g opacity={look.limbs} stroke={mix("#f08a1a", "#d97f70", look.pink)} strokeWidth={4.5} strokeLinecap="round" fill="none">
        <path d="M-2 38 Q14 46 30 38" />
        <path d="M30 38 l9 -3 M30 38 l10 3 M30 38 l7 8" strokeWidth={2.6} />
      </g>
      {/* asa */}
      <path
        d="M-34 -4 Q-4 -22 24 2 Q4 16 -28 14 Z"
        fill={wing}
        stroke={bodyDark}
        strokeWidth={1.5}
        opacity={0.35 + 0.65 * look.limbs}
      />
      {/* cabeça (gira para a câmara de ar no fim) */}
      <g transform={`rotate(${-38 * look.beakUp} 22 -20)`}>
        <circle cx={26} cy={-26} r={headR} fill={body} stroke={bodyDark} strokeWidth={2} />
        {look.fuzz > 0 && (
          <path d="M14 -46 q4 -8 8 0 q4 -8 8 0" fill="none" stroke="#fff1a8" strokeWidth={2.4} strokeLinecap="round" opacity={look.fuzz} />
        )}
        {look.eyeOpen ? (
          <>
            <circle cx={34} cy={-30} r={9 * look.head} fill="#3b2626" opacity={0.85} />
            <circle cx={36.5} cy={-33} r={2.6 * look.head} fill="#fff" opacity={0.9} />
          </>
        ) : (
          <path d="M28 -30 q6 5 12 0" fill="none" stroke="#5a3b2a" strokeWidth={2.4} strokeLinecap="round" />
        )}
        <path d={`M${26 + headR * 0.82} -22 l${10 * look.head} 5 l${-11 * look.head} 5 Z`} fill="#f39b1f" opacity={look.limbs} />
      </g>
      {/* coração visível enquanto a pele é fina */}
      {look.pink > 0.4 && <circle className={heartClass} cx={6} cy={4} r={6} fill="#d7263d" opacity={0.75 * look.pink} />}
    </g>
  );
}

export function EggScene({ progress, className, title }: { progress: number; className?: string; title?: string }) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "");
  const p = Math.min(21, Math.max(0, progress));
  const id = (s: string) => `${s}-${uid}`;
  const hatching = p >= 20.75;

  // câmara de ar cresce e, no fim, inclina
  const ac = lerp(10, 46, p / 18) + lerp(0, 10, seg(p, 18, 20));
  const tilt = lerp(0, 14, seg(p, 18.5, 20));
  const acL = 24 + ac + tilt;
  const acR = 24 + ac - tilt * 0.3;

  // gema encolhe e desce; no fim entra na barriga
  const yolkR = p < 18 ? lerp(60, 30, p / 18) : lerp(30, 0, seg(p, 18, 20.5));
  const yolkX = lerp(120, 128, p / 18);
  const yolkY = lerp(172, 222, p / 18);

  // embrião
  const ex = p < 6 ? lerp(120, 118, p / 6) : lerp(118, 116, seg(p, 6, 18));
  const ey = p < 6 ? lerp(124, 128, p / 6) : lerp(128, 158, seg(p, 6, 18));
  const scale = p < 6 ? 1 : lerp(0.3, 0.72, seg(p, 6, 12)) + lerp(0, 0.62, seg(p, 12, 19));

  // vasos
  const vExt = p < 2 ? 0 : lerp(16, 90, seg(p, 2, 5)) + lerp(0, 40, seg(p, 5, 10));
  const vOp = p < 2 ? 0 : lerp(0.4, 0.72, seg(p, 2, 3.5)) * lerp(1, 0.35, seg(p, 14, 19)) * lerp(1, 0, seg(p, 19.5, 20.6));

  const look: Look = {
    pink: 1 - seg(p, 10, 13.5),
    fuzz: seg(p, 11, 14),
    eyeOpen: p < 13,
    beakUp: seg(p, 16, 19),
    head: lerp(1.35, 1, seg(p, 6, 13)),
    limbs: lerp(0.35, 1, seg(p, 6, 9)),
  };

  const heart = id("hb");
  const vesselsKey = Math.floor(p);

  return (
    <svg viewBox="0 0 240 300" className={className} role="img" aria-label={title ?? "Ilustração do ovo por dentro"}>
      {title && <title>{title}</title>}
      <style>{`
        .${id("bob")} { animation: bob-${uid} 3.6s ease-in-out infinite; }
        .${heart} { transform-box: fill-box; transform-origin: center; animation: hb-${uid} 0.85s ease-in-out infinite; }
        .${id("ves")} path { stroke-dasharray: 1; stroke-dashoffset: 1; animation: draw-${uid} 1.8s ease-out forwards; }
        .${id("wob")} { transform-box: fill-box; transform-origin: 50% 90%; animation: wob-${uid} 2.6s ease-in-out infinite; }
        .${id("glow")} { animation: glow-${uid} 4s ease-in-out infinite; }
        .${id("flap")} { transform-box: fill-box; transform-origin: 80% 20%; animation: flap-${uid} 0.9s ease-in-out infinite; }
        @keyframes bob-${uid} { 0%,100% { transform: translateY(0) } 50% { transform: translateY(-1.6px) } }
        @keyframes hb-${uid} { 0%,100% { transform: scale(1) } 18% { transform: scale(1.4) } 36% { transform: scale(0.95) } }
        @keyframes draw-${uid} { to { stroke-dashoffset: 0 } }
        @keyframes wob-${uid} { 0%,70%,100% { transform: rotate(0) } 76% { transform: rotate(-3deg) } 84% { transform: rotate(3deg) } 92% { transform: rotate(-1.5deg) } }
        @keyframes glow-${uid} { 0%,100% { opacity: .75 } 50% { opacity: 1 } }
        @keyframes flap-${uid} { 0%,100% { transform: rotate(0) } 50% { transform: rotate(-14deg) } }
        @media (prefers-reduced-motion: reduce) {
          .${id("bob")}, .${heart}, .${id("wob")}, .${id("glow")}, .${id("flap")} { animation: none; }
          .${id("ves")} path { animation: none; stroke-dashoffset: 0; }
        }
      `}</style>
      <defs>
        <radialGradient id={id("halo")} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#fff1c2" />
          <stop offset="60%" stopColor="#fff6dc" stopOpacity={0.7} />
          <stop offset="100%" stopColor="#fffdf8" stopOpacity={0} />
        </radialGradient>
        <radialGradient id={id("alb")} cx="50%" cy="58%" r="62%">
          <stop offset="0%" stopColor="#fff8e4" />
          <stop offset="70%" stopColor="#ffe9b8" />
          <stop offset="100%" stopColor="#f8d58e" />
        </radialGradient>
        <radialGradient id={id("yolk")} cx="40%" cy="35%" r="70%">
          <stop offset="0%" stopColor="#ffe27a" />
          <stop offset="60%" stopColor="#ffc21f" />
          <stop offset="100%" stopColor="#ef9f0a" />
        </radialGradient>
        <clipPath id={id("clip")}>
          <path d={EGG} />
        </clipPath>
        <clipPath id={id("bottom")}>
          <path d={`M0 300 V150 ${JAG} V300 Z`} />
        </clipPath>
      </defs>

      <circle className={id("glow")} cx={120} cy={154} r={128} fill={`url(#${id("halo")})`} />
      <ellipse cx={120} cy={290} rx={62} ry={6} fill="#c2ac74" opacity={0.25} />

      {!hatching ? (
        <g className={p >= 19.5 ? id("wob") : undefined}>
          <path d={EGG} fill={`url(#${id("alb")})`} />
          <g clipPath={`url(#${id("clip")})`}>
            {/* gema */}
            {yolkR > 0.5 && <circle cx={yolkX} cy={yolkY} r={yolkR} fill={`url(#${id("yolk")})`} opacity={0.95} />}
            {/* vasos */}
            {vOp > 0.01 && (
              <g
                key={vesselsKey}
                className={id("ves")}
                transform={`translate(${ex} ${ey + 6}) scale(${vExt})`}
                opacity={vOp}
                fill="none"
                stroke="#c62f3a"
                strokeLinecap="round"
              >
                {VESSELS.map((v, i) => (
                  <path key={i} d={v.d} pathLength={1} strokeWidth={v.w * 0.65} vectorEffect="non-scaling-stroke" />
                ))}
              </g>
            )}
            {/* câmara de ar */}
            <path d={`M0 0 H240 V${acR} Q120 ${(acL + acR) / 2 + 7} 0 ${acL} Z`} fill="#fffcf2" />
            <path
              d={`M0 ${acL} Q120 ${(acL + acR) / 2 + 7} 240 ${acR}`}
              fill="none"
              stroke="#e3c88d"
              strokeWidth={1.5}
              strokeDasharray="4 3"
            />
            {/* embrião */}
            <g className={id("bob")}>
              {p < 1.5 ? (
                <g transform={`translate(${ex} ${ey})`}>
                  <ellipse rx={lerp(8, 12, p)} ry={lerp(5, 5.5, p)} fill="#fffaf0" opacity={0.9} />
                  <ellipse rx={lerp(4, 9, p)} ry={2.2} fill="#f6dcc6" opacity={lerp(0.2, 0.9, p)} />
                </g>
              ) : p < 6 ? (
                (() => {
                  const r = lerp(6, 17, seg(p, 1.5, 6));
                  const a0 = (-70 * Math.PI) / 180;
                  const a1 = (70 * Math.PI) / 180;
                  const pt = (a: number) => [ex - Math.cos(a) * r, ey + Math.sin(a) * r] as const;
                  const [x0, y0] = pt(a0);
                  const [x1, y1] = pt(a1);
                  return (
                    <g>
                      <path
                        d={`M${x0} ${y0} A${r} ${r} 0 1 0 ${x1} ${y1}`}
                        fill="none"
                        stroke="#f5bfae"
                        strokeWidth={r * 0.85}
                        strokeLinecap="round"
                        opacity={0.95}
                      />
                      <circle cx={x0} cy={y0 - r * 0.1} r={r * 0.62} fill="#f5bfae" />
                      {p >= 3 && (
                        <>
                          <ellipse cx={ex - r * 1.2} cy={ey - r * 0.1} rx={r * 0.32} ry={r * 0.18} fill="#eaa898" />
                          <ellipse cx={ex - r * 0.9} cy={ey + r * 0.85} rx={r * 0.3} ry={r * 0.18} fill="#eaa898" />
                        </>
                      )}
                      {p >= 3.5 && <circle cx={x0 + r * 0.12} cy={y0 - r * 0.12} r={r * lerp(0.15, 0.3, seg(p, 3.5, 5))} fill="#3b2626" opacity={0.8} />}
                      <circle className={heart} cx={ex - r * 0.15} cy={ey - r * 0.05} r={r * 0.26} fill="#d7263d" />
                    </g>
                  );
                })()
              ) : (
                <g transform={`translate(${ex} ${ey}) scale(${scale})`}>
                  <Curled look={look} heartClass={heart} />
                </g>
              )}
            </g>
            {/* bicagem interna: o bico entra na câmara de ar */}
            {p >= 19.6 && (
              <path d={`M150 ${acR + 8} l6 -12 l4 13 Z`} fill="#f39b1f" opacity={seg(p, 19.6, 20.2)} />
            )}
          </g>
          <path d={EGG} fill="none" stroke="#d6b97f" strokeWidth={5} />
          <path d="M70 70 Q84 46 108 38" fill="none" stroke="#fff" strokeWidth={5} strokeLinecap="round" opacity={0.6} />
          {/* bicagem externa: primeira rachadura */}
          {p >= 20.3 && (
            <path d="M150 52 l6 6 l-5 4 l7 5 l-4 5" fill="none" stroke="#8a6a3a" strokeWidth={2} strokeLinecap="round" opacity={seg(p, 20.3, 20.6)} />
          )}
        </g>
      ) : (
        <g>
          {/* nascimento: o filhote sai da casca */}
          <g transform="translate(120 128)">
            <g className={id("flap")}>
              <path d="M-38 16 Q-66 4 -74 -22 Q-48 -16 -28 4 Z" fill="#f6c21c" stroke="#eaa400" strokeWidth={2} />
            </g>
            <ellipse cx={0} cy={34} rx={46} ry={40} fill="#ffd23f" stroke="#eaa400" strokeWidth={2} />
            <circle cx={6} cy={-40} r={30} fill="#ffd23f" stroke="#eaa400" strokeWidth={2} />
            <path d="M-6 -70 q5 -10 10 0 q5 -10 10 0" fill="none" stroke="#ffe680" strokeWidth={3} strokeLinecap="round" />
            <circle cx={16} cy={-44} r={6} fill="#2e1f1f" />
            <circle cx={18} cy={-46.5} r={1.8} fill="#fff" />
            <path d="M34 -38 l15 5 l-15 6 Z" fill="#f39b1f" />
            <circle cx={22} cy={-30} r={5} fill="#ffb4a0" opacity={0.6} />
          </g>
          {/* metade de baixo da casca, na frente do filhote */}
          <g clipPath={`url(#${id("bottom")})`}>
            <path d={EGG} fill="#fbf0d6" stroke="#d6b97f" strokeWidth={5} />
          </g>
          {[
            [40, 270, 20],
            [184, 274, -30],
            [204, 256, 50],
            [24, 250, -60],
            [214, 230, 15],
          ].map(([x, y, r], i) => (
            <path key={i} d="M0 0 l8 -3 l3 6 l-9 2 Z" transform={`translate(${x} ${y}) rotate(${r})`} fill="#fbf0d6" stroke="#d6b97f" strokeWidth={1.5} />
          ))}
        </g>
      )}
    </svg>
  );
}
