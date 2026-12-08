/**
 * Calendário de incubação por espécie: faixas de temperatura e umidade, dias
 * importantes, tarefas de cada dia e o que acontece dentro do ovo.
 *
 * Os valores seguem a cartilha ChocaBeca (mesma tabela das espécies) e os
 * guias de extensão rural usados como referência no projeto. O dia 0 é o dia
 * em que os ovos entram na chocadeira.
 */

export type SpeciesId = "galinha" | "codorna" | "pato" | "pato-crioulo" | "angola" | "peru" | "ganso";

export interface Faixa {
  tempMin: number;
  tempMax: number;
  humMin: number;
  humMax: number;
}

export interface Species {
  id: SpeciesId;
  name: string;
  /** "da galinha", "do pato" */
  da: string;
  /** "na galinha", "no pato" */
  na: string;
  /** Como chamar o filhote ("pintinho", "patinho"...) */
  chick: string;
  chickPlural: string;
  /** Dia esperado do nascimento */
  days: number;
  /** Primeiro e último dia em que é normal nascer */
  hatchWindow: [number, number];
  /** Dia de parar a rolagem e entrar na fase de nascimento */
  lockdownDay: number;
  candlingDays: number[];
  /** Aves aquáticas: resfriar e borrifar os ovos a partir deste dia */
  coolingFrom: number | null;
  incubation: Faixa;
  hatch: Faixa;
  note?: string;
}

export const SPECIES: Species[] = [
  {
    id: "galinha",
    name: "Galinha",
    da: "da galinha",
    na: "na galinha",
    chick: "pintinho",
    chickPlural: "pintinhos",
    days: 21,
    hatchWindow: [20, 22],
    lockdownDay: 18,
    candlingDays: [7, 14],
    coolingFrom: null,
    incubation: { tempMin: 37.5, tempMax: 37.8, humMin: 50, humMax: 60 },
    hatch: { tempMin: 37.2, tempMax: 37.5, humMin: 65, humMax: 70 },
  },
  {
    id: "codorna",
    name: "Codorna",
    da: "da codorna",
    na: "na codorna",
    chick: "filhote",
    chickPlural: "filhotes",
    days: 17,
    hatchWindow: [16, 18],
    lockdownDay: 15,
    candlingDays: [5, 10],
    coolingFrom: null,
    incubation: { tempMin: 37.5, tempMax: 37.8, humMin: 50, humMax: 60 },
    hatch: { tempMin: 37.2, tempMax: 37.5, humMin: 65, humMax: 70 },
    note: "A casca pintada da codorna dificulta a ovoscopia: use luz forte e lugar bem escuro.",
  },
  {
    id: "pato",
    name: "Pato",
    da: "do pato",
    na: "no pato",
    chick: "patinho",
    chickPlural: "patinhos",
    days: 28,
    hatchWindow: [27, 29],
    lockdownDay: 25,
    candlingDays: [7, 14, 21],
    coolingFrom: 10,
    incubation: { tempMin: 37.5, tempMax: 37.8, humMin: 55, humMax: 60 },
    hatch: { tempMin: 37.2, tempMax: 37.5, humMin: 65, humMax: 75 },
  },
  {
    id: "pato-crioulo",
    name: "Pato crioulo",
    da: "do pato crioulo",
    na: "no pato crioulo",
    chick: "patinho",
    chickPlural: "patinhos",
    days: 35,
    hatchWindow: [34, 37],
    lockdownDay: 31,
    candlingDays: [8, 16, 25],
    coolingFrom: 12,
    incubation: { tempMin: 37.5, tempMax: 37.8, humMin: 55, humMax: 60 },
    hatch: { tempMin: 37.2, tempMax: 37.5, humMin: 65, humMax: 75 },
  },
  {
    id: "angola",
    name: "Galinha-d'angola",
    da: "da galinha-d'angola",
    na: "na galinha-d'angola",
    chick: "filhote",
    chickPlural: "filhotes",
    days: 27,
    hatchWindow: [26, 28],
    lockdownDay: 25,
    candlingDays: [7, 14, 21],
    coolingFrom: null,
    incubation: { tempMin: 37.5, tempMax: 37.8, humMin: 50, humMax: 60 },
    hatch: { tempMin: 37.2, tempMax: 37.5, humMin: 65, humMax: 70 },
    note: "A casca da angola é grossa e escura: a ovoscopia funciona melhor a partir do dia 10.",
  },
  {
    id: "peru",
    name: "Peru",
    da: "do peru",
    na: "no peru",
    chick: "peruzinho",
    chickPlural: "peruzinhos",
    days: 28,
    hatchWindow: [27, 28],
    lockdownDay: 25,
    candlingDays: [7, 14, 21],
    coolingFrom: null,
    incubation: { tempMin: 37.2, tempMax: 37.5, humMin: 50, humMax: 60 },
    hatch: { tempMin: 37.0, tempMax: 37.3, humMin: 65, humMax: 70 },
  },
  {
    id: "ganso",
    name: "Ganso",
    da: "do ganso",
    na: "no ganso",
    chick: "gansinho",
    chickPlural: "gansinhos",
    days: 30,
    hatchWindow: [28, 34],
    lockdownDay: 25,
    candlingDays: [7, 14, 21],
    coolingFrom: 10,
    incubation: { tempMin: 37.2, tempMax: 37.5, humMin: 55, humMax: 65 },
    hatch: { tempMin: 37.0, tempMax: 37.3, humMin: 70, humMax: 75 },
  },
];

export const SPECIES_IDS = SPECIES.map((s) => s.id) as [SpeciesId, ...SpeciesId[]];

export function getSpecies(id: string): Species {
  return SPECIES.find((s) => s.id === id) ?? SPECIES[0]!;
}

export function isSpeciesId(id: string): id is SpeciesId {
  return SPECIES.some((s) => s.id === id);
}

// ------------------------------------------------------------------ datas

const TZ = "America/Fortaleza";

/** Data de hoje (AAAA-MM-DD) no fuso do semiárido. */
export function todayISO(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

function toUTC(iso: string) {
  const [y = 1970, m = 1, d = 1] = iso.slice(0, 10).split("-").map(Number);
  return Date.UTC(y, m - 1, d);
}

export function addDaysISO(iso: string, n: number): string {
  return new Date(toUTC(iso) + n * 86400000).toISOString().slice(0, 10);
}

export function diffDaysISO(from: string, to: string): number {
  return Math.round((toUTC(to) - toUTC(from)) / 86400000);
}

/** Dia da incubação: 0 no dia em que os ovos entraram. */
export function incubationDay(startedOn: string, today: string = todayISO()): number {
  return diffDaysISO(startedOn, today);
}

const weekday = new Intl.DateTimeFormat("pt-BR", { weekday: "short", timeZone: "UTC" });
const dayMonth = new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "2-digit", timeZone: "UTC" });
const longDate = new Intl.DateTimeFormat("pt-BR", { day: "numeric", month: "long", timeZone: "UTC" });

export function formatDayMonth(iso: string) {
  return dayMonth.format(new Date(toUTC(iso)));
}
export function formatWeekday(iso: string) {
  return weekday.format(new Date(toUTC(iso))).replace(".", "");
}
export function formatLongDate(iso: string) {
  return longDate.format(new Date(toUTC(iso)));
}

// ------------------------------------------------------------------ fases

export type Phase = "antes" | "entrada" | "incubacao" | "nascimento" | "encerramento";

export function phaseOf(sp: Species, day: number): Phase {
  if (day < 0) return "antes";
  if (day === 0) return "entrada";
  if (day < sp.lockdownDay) return "incubacao";
  if (day <= sp.hatchWindow[1]) return "nascimento";
  return "encerramento";
}

export const PHASE_LABEL: Record<Phase, string> = {
  antes: "Ainda não começou",
  entrada: "Entrada dos ovos",
  incubacao: "Incubação",
  nascimento: "Fase de nascimento",
  encerramento: "Fim do prazo",
};

/** Faixa que deve estar no controlador naquele dia. */
export function targetFor(sp: Species, day: number): Faixa {
  return day >= sp.lockdownDay ? sp.hatch : sp.incubation;
}

// ------------------------------------------------------------------ tarefas

export type TaskIcon =
  | "ovo"
  | "rolagem"
  | "termometro"
  | "gota"
  | "lanterna"
  | "porta"
  | "filhote"
  | "limpeza"
  | "resfriar"
  | "alarme"
  | "anotar";

export interface DayTask {
  /** Identificador estável dentro do dia (guarda o "feito") */
  key: string;
  title: string;
  detail: string;
  icon: TaskIcon;
  /** Tarefa especial do dia (aparece em destaque e no calendário) */
  important?: boolean;
  /** Ação que o site faz por você */
  action?: "alarme-incubacao" | "alarme-nascimento" | "encerrar";
}

const n1 = (v: number) => v.toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const faixaTemp = (f: Faixa) => `${n1(f.tempMin)} a ${n1(f.tempMax)} °C`;
const faixaUmid = (f: Faixa) => `${f.humMin} a ${f.humMax}%`;

function rotina(sp: Species, day: number): DayTask[] {
  const f = targetFor(sp, day);
  const tasks: DayTask[] = [
    {
      key: "conferir",
      title: "Confira temperatura e umidade",
      detail: `O certo hoje: ${faixaTemp(f)} e umidade de ${faixaUmid(f)}. Veja no site ou no visor do controlador, duas ou três vezes ao dia.`,
      icon: "termometro",
    },
  ];
  if (day < sp.lockdownDay) {
    tasks.push({
      key: "rolagem",
      title: "Confira se os ovos estão virando",
      detail: "Os roletes giram devagar comandados pelo temporizador. Se pararam, veja o botão da rolagem e o temporizador.",
      icon: "rolagem",
    });
  } else {
    tasks.push({
      key: "porta",
      title: "Mantenha a porta fechada",
      detail: "Abrir agora derruba a umidade e pode prender o filhote na casca. Olhe pelo visor e abra só se for indispensável.",
      icon: "porta",
    });
  }
  tasks.push({
    key: "agua",
    title: "Complete a água do reservatório",
    detail: "Use água limpa. O site avisa quando o nível fica baixo.",
    icon: "gota",
  });
  return tasks;
}

const CANDLING_TEXT = [
  "No escuro, encoste o ovo no ovoscópio. Fértil: aparecem veias vermelhas como uma aranha e um ponto escuro. Claro, sem nada: não foi fecundado, retire. Anel de sangue: o embrião morreu, retire.",
  "O embrião aparece como uma mancha escura que se mexe, com veias grossas. Retire os ovos que ficaram claros, turvos ou com cheiro ruim.",
  "O ovo fica quase todo escuro e só a câmara de ar, na ponta mais larga, fica clara. Retire os que pararam de se desenvolver.",
];

/** Tarefas do dia, da mais importante para a rotina. */
export function tasksForDay(sp: Species, day: number): DayTask[] {
  const t: DayTask[] = [];
  const [hatchStart, hatchEnd] = sp.hatchWindow;

  if (day < 0) return [];

  if (day === 0) {
    t.push(
      {
        key: "controlador",
        title: "Ajuste o controlador",
        detail: `Temperatura de ${faixaTemp(sp.incubation)} e umidade de ${faixaUmid(sp.incubation)}. O ideal é deixar a chocadeira ligada vazia por 24 h antes, para estabilizar.`,
        icon: "termometro",
        important: true,
      },
      {
        key: "ovos",
        title: "Coloque os ovos nos roletes",
        detail: "Ovos limpos, sem rachaduras, com até 7 dias de postura e já em temperatura ambiente. Marque com lápis um X de um lado e um O do outro para conferir a virada.",
        icon: "ovo",
        important: true,
      },
      {
        key: "ligar-rolagem",
        title: "Ligue a rolagem dos ovos",
        detail: "Ligue o botão da rolagem. O temporizador vira os ovos várias vezes ao dia, sem você precisar mexer.",
        icon: "rolagem",
        important: true,
      },
      {
        key: "alarmes",
        title: `Use os limites de alarme ${sp.da}`,
        detail: `O site passa a avisar fora de ${faixaTemp(sp.incubation)} e ${faixaUmid(sp.incubation)}.`,
        icon: "alarme",
        action: "alarme-incubacao",
      },
      {
        key: "agua",
        title: "Encha o reservatório de água",
        detail: "Nas primeiras horas a temperatura cai por causa dos ovos frios. É normal levar algumas horas para estabilizar: não mexa no controlador por isso.",
        icon: "gota",
      },
    );
    return t;
  }

  const candleIndex = sp.candlingDays.indexOf(day);
  if (candleIndex >= 0) {
    t.push({
      key: "ovoscopia",
      title: candleIndex === 0 ? "Faça a primeira ovoscopia" : "Faça a ovoscopia",
      detail: CANDLING_TEXT[Math.min(candleIndex, CANDLING_TEXT.length - 1)] + (candleIndex === 0 && sp.note ? ` ${sp.note}` : ""),
      icon: "lanterna",
      important: true,
    });
    t.push({
      key: "anotar-ovoscopia",
      title: "Anote quantos ovos retirou",
      detail: "Guarde o número dos ovos claros (inférteis). No final você informa no site para saber a taxa de nascimento dos ovos férteis.",
      icon: "anotar",
    });
  }

  if (sp.coolingFrom !== null && day >= sp.coolingFrom && day < sp.lockdownDay) {
    t.push({
      key: "resfriar",
      title: "Resfrie e borrife os ovos",
      detail: "Uma vez por dia, abra a porta por 10 a 15 minutos e borrife água morna nos ovos. Ovos de aves aquáticas nascem melhor assim.",
      icon: "resfriar",
      important: candleIndex < 0 && day === sp.coolingFrom,
    });
  }

  if (day === sp.lockdownDay) {
    t.push(
      {
        key: "desligar-rolagem",
        title: "Desligue a rolagem dos ovos",
        detail: "Desligue o botão da rolagem e deixe os ovos deitados e parados. A partir de hoje eles não viram mais: o filhote está se posicionando para nascer.",
        icon: "rolagem",
        important: true,
      },
      {
        key: "diminuir-temperatura",
        title: "Diminua a temperatura",
        detail: `Ajuste o controlador para ${faixaTemp(sp.hatch)}. Os embriões já produzem calor próprio.`,
        icon: "termometro",
        important: true,
      },
      {
        key: "aumentar-umidade",
        title: "Aumente a umidade",
        detail: `Ajuste a umidade para ${faixaUmid(sp.hatch)}. Umidade alta impede que a membrana seque e prenda o filhote.`,
        icon: "gota",
        important: true,
      },
      {
        key: "alarmes",
        title: "Mude os limites de alarme para a fase de nascimento",
        detail: `O site passa a avisar fora de ${faixaTemp(sp.hatch)} e ${faixaUmid(sp.hatch)}.`,
        icon: "alarme",
        action: "alarme-nascimento",
      },
      {
        key: "fechar",
        title: "Complete a água e feche a porta",
        detail: "Se quiser, faça uma última ovoscopia rápida antes. Daqui até o nascimento, abra o mínimo possível.",
        icon: "porta",
      },
    );
    return t;
  }

  if (day > sp.lockdownDay && day <= hatchEnd) {
    if (day >= hatchStart) {
      t.push({
        key: "nascimento",
        title: day === hatchStart ? `Os ${sp.chickPlural} podem começar a nascer` : `Acompanhe o nascimento`,
        detail:
          "Primeiro aparece um furinho na casca (bicagem). Do furo até sair pode levar de 12 a 24 h. Não ajude a abrir a casca: o filhote ainda está absorvendo a gema e os vasos.",
        icon: "filhote",
        important: true,
      });
      t.push({
        key: "secar",
        title: `Deixe os ${sp.chickPlural} secarem lá dentro`,
        detail: "Eles nascem molhados e cansados e ficam fofos em algumas horas. Podem ficar até 24 h sem comer nem beber.",
        icon: "filhote",
      });
    }
    if (day === hatchEnd) {
      t.push({
        key: "registrar",
        title: "Registre quantos nasceram",
        detail: "Quando acabar o nascimento, informe no site quantos ovos chocaram. Assim você acompanha o resultado de cada ninhada.",
        icon: "anotar",
        important: true,
        action: "encerrar",
      });
    }
    return [...t, ...rotina(sp, day)];
  }

  if (day > hatchEnd) {
    t.push(
      {
        key: "criadeira",
        title: `Leve os ${sp.chickPlural} para a criadeira`,
        detail: "Caixa ou cercado com lâmpada de aquecimento, água rasa (com pedrinhas para não afogar) e ração inicial.",
        icon: "filhote",
        important: true,
      },
      {
        key: "registrar",
        title: "Registre quantos nasceram",
        detail: "Informe no site quantos ovos chocaram para fechar a ninhada e ver a taxa de nascimento.",
        icon: "anotar",
        important: true,
        action: "encerrar",
      },
      {
        key: "limpar",
        title: "Limpe a chocadeira",
        detail: "Desligue, retire cascas e ovos que não nasceram, lave com água e sabão e deixe secar aberta antes da próxima ninhada.",
        icon: "limpeza",
      },
    );
    return t;
  }

  return [...t, ...rotina(sp, day)];
}

/** Marco do dia para o calendário (texto curto) ou null em dias comuns. */
export function milestone(sp: Species, day: number): { label: string; icon: TaskIcon } | null {
  if (day === 0) return { label: "Entrada dos ovos", icon: "ovo" };
  if (sp.candlingDays.includes(day)) return { label: "Ovoscopia", icon: "lanterna" };
  if (day === sp.lockdownDay) return { label: "Parar a rolagem", icon: "rolagem" };
  if (day === sp.days) return { label: "Nascimento previsto", icon: "filhote" };
  if (day >= sp.hatchWindow[0] && day <= sp.hatchWindow[1]) return { label: "Pode nascer", icon: "filhote" };
  if (sp.coolingFrom !== null && day === sp.coolingFrom) return { label: "Começar a borrifar", icon: "resfriar" };
  return null;
}

// ------------------------------------------------------------------ embrião

export interface EmbryoStage {
  title: string;
  text: string;
  /** Tamanho aproximado do embrião de galinha, para dar noção */
  size?: string;
}

/**
 * Desenvolvimento do embrião de galinha, dia a dia (0 a 21). Para as outras
 * espécies as fases são as mesmas, em ritmo proporcional ao tempo de incubação.
 */
export const EMBRYO_STAGES: EmbryoStage[] = [
  { title: "O começo de tudo", text: "O ovo fértil tem na gema um pequeno disco claro, do tamanho de uma cabeça de alfinete. Com o calor da chocadeira as células voltam a se multiplicar." },
  { title: "O corpo começa a se formar", text: "Aparece uma linha que vai virar a coluna e o sistema nervoso. Já se formam os primeiros sinais da cabeça e dos olhos.", size: "2 mm" },
  { title: "O coração começa a bater", text: "Um tubo minúsculo começa a pulsar: é o coração. Surgem os primeiros vasos de sangue, que vão buscar alimento na gema.", size: "4 mm" },
  { title: "A aranha de veias", text: "Os vasos se espalham pela gema como uma teia vermelha. Aparecem os brotinhos das asas e das pernas.", size: "6 mm" },
  { title: "Os olhos aparecem", text: "Os olhos já são um ponto escuro, grande em relação ao corpo. O embrião deita de lado sobre a gema e se curva em forma de C.", size: "8 mm" },
  { title: "Joelhos e cotovelos", text: "As asas e as pernas dobram nas juntas. O embrião cresce rápido e o coração bate forte.", size: "10 mm" },
  { title: "Começa o bico", text: "Desenha-se a ponta do bico. O embrião já faz pequenos movimentos dentro do ovo.", size: "12 mm" },
  { title: "Dedos à vista", text: "Os dedos das patas e das asas aparecem. Na ovoscopia dá para ver o ponto escuro com as veias: sinal de ovo fértil e vivo.", size: "15 mm" },
  { title: "Nascem as primeiras penas", text: "Pequenos pontos na pele marcam onde vão nascer as penas. O bico superior e o inferior se separam.", size: "18 mm" },
  { title: "Já parece uma ave", text: "Com bico, asas e pernas bem formados, o embrião já tem jeito de ave. O bico se abre e se fecha.", size: "2 cm" },
  { title: "Bico mais firme", text: "O bico endurece e surgem as unhas. Os dedos ficam separados.", size: "2,5 cm" },
  { title: "Penugem aparecendo", text: "A penugem começa a crescer nas costas e nas asas. A barriga se fecha por fora.", size: "3 cm" },
  { title: "Corpo coberto de penugem", text: "A penugem cobre quase todo o corpo. O embrião ocupa cada vez mais espaço no ovo.", size: "3,5 cm" },
  { title: "Escamas nas pernas", text: "Aparecem as escamas e as unhas das pernas. Os ossos ficam mais firmes.", size: "4 cm" },
  { title: "Virando para nascer", text: "O embrião começa a girar até ficar com a cabeça voltada para a ponta mais larga do ovo, onde fica a câmara de ar.", size: "4,5 cm" },
  { title: "Órgãos quase prontos", text: "O intestino se acomoda dentro da barriga. A clara do ovo já foi quase toda consumida.", size: "5 cm" },
  { title: "Penugem completa", text: "O corpo está todo coberto de penugem. Agora a gema é o principal alimento.", size: "5,5 cm" },
  { title: "Bico para a câmara de ar", text: "O bico fica embaixo da asa direita, apontado para a câmara de ar. O líquido em volta do embrião diminui.", size: "6 cm" },
  { title: "Posição de nascimento", text: "O filhote ocupa quase todo o ovo e já está na posição de nascer. Por isso a rolagem é desligada.", size: "6,5 cm" },
  { title: "A gema entra na barriga", text: "A gema começa a ser puxada para dentro da barriga: é a reserva de alimento para os primeiros dias de vida." },
  { title: "Primeira respiração", text: "O filhote fura a película da câmara de ar e respira pela primeira vez. Às vezes já dá para ouvir piar dentro do ovo." },
  { title: "Nascimento", text: "O filhote fura a casca, gira por dentro cortando um anel e empurra até sair. Nasce molhado e em poucas horas fica sequinho." },
];

/** Fase do embrião (0 a 21, escala da galinha) para o dia daquela espécie. */
export function embryoStageIndex(sp: Species, day: number): number {
  if (day <= 0) return 0;
  // Até a parada da rolagem o ritmo acompanha a galinha (0 a 18); depois, de 18 a 21
  if (day <= sp.lockdownDay) return Math.round((day * 18) / sp.lockdownDay);
  const rest = Math.max(1, sp.days - sp.lockdownDay);
  return Math.min(21, Math.round(18 + ((day - sp.lockdownDay) * 3) / rest));
}

/** Valor contínuo (0 a 21) para a ilustração animar suave entre os dias. */
export function embryoProgress(sp: Species, day: number): number {
  if (day <= 0) return 0;
  if (day <= sp.lockdownDay) return (day * 18) / sp.lockdownDay;
  const rest = Math.max(1, sp.days - sp.lockdownDay);
  return Math.min(21, 18 + ((day - sp.lockdownDay) * 3) / rest);
}

// ------------------------------------------------------------------ resultado

export function hatchRate(eggs: number, hatched: number | null): number | null {
  if (hatched === null || eggs <= 0) return null;
  return Math.round((hatched / eggs) * 100);
}

/** Taxa sobre os ovos férteis (descontando os claros da ovoscopia). */
export function fertileHatchRate(eggs: number, hatched: number | null, infertile: number | null): number | null {
  if (hatched === null || infertile === null) return null;
  const fertile = eggs - infertile;
  if (fertile <= 0) return null;
  return Math.round((hatched / fertile) * 100);
}
