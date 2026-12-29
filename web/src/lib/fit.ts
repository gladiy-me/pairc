import { privateText } from "./privateText";
// Public matching vocabulary. Never use private contact, wallet or identity as evidence of fit.
export type Conditions = {
  intent?: "hire" | "work" | "collaborate";
  budget?: string;
  language?: string;
  start?: string;
};
export const languages = [
  "English",
  "Spanish",
  "French",
  "German",
  "Portuguese",
  "Russian",
  "Chinese",
  "Japanese",
  "Korean",
  "Hindi",
  "Arabic",
] as const;

export function parseConditions(raw: unknown): Conditions | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const { intent, budget, language, start } = raw as Record<string, unknown>;
  const output: Conditions = {};
  if (intent !== undefined && intent !== "") {
    if (intent !== "work" && intent !== "hire" && intent !== "collaborate") return null;
    output.intent = intent;
  }
  if (language !== undefined && language !== "") {
    if (typeof language !== "string" || !languages.some((l) => l === language)) return null;
    output.language = language;
  }
  if (budget !== undefined && budget !== "") {
    if (!["work", "hire"].includes(output.intent || "") || typeof budget !== "string" || !/^[1-9]\d{0,8}$/.test(budget))
      return null;
    output.budget = budget;
  }
  if (start !== undefined && start !== "") {
    if (
      !["work", "hire"].includes(output.intent || "") ||
      typeof start !== "string" ||
      !/^\d{4}-\d\d-\d\d$/.test(start)
    )
      return null;
    const d = new Date(start);
    if (!Number.isFinite(d.getTime()) || d.toISOString().slice(0, 10) !== start) return null;
    output.start = start;
  }
  return output;
}

export function compareConditions(
  a: Conditions = {},
  b: Conditions = {},
  today = new Date().toISOString().slice(0, 10),
) {
  const agreed: string[] = [];
  if (a.language && b.language) {
    if (a.language !== b.language) return null;
    agreed.push(a.language);
  }
  const hire = a.intent === "hire" ? a : b.intent === "hire" ? b : undefined;
  const work = a.intent === "work" ? a : b.intent === "work" ? b : undefined;
  if (hire?.start && hire.start < today) return null;
  if (a.intent && b.intent) {
    if (hire && work) {
      agreed.push("Hiring & available for work");
      if (hire.budget && work.budget) {
        if (Number(hire.budget) < Number(work.budget)) return null;
        agreed.push("Budgets overlap");
      }
      if (hire.start && work.start) {
        if (hire.start < work.start) return null;
        agreed.push("Start dates align");
      }
    } else if (a.intent === "collaborate" && b.intent === "collaborate") agreed.push("Collaboration");
    else return null;
  }
  const unknown: string[] = [];
  if (!a.language || !b.language) unknown.push("working language");
  if (!a.intent || !b.intent) unknown.push("type of collaboration");
  if (hire || work) {
    if (!hire?.budget || !work?.budget) unknown.push("budget");
    if (!hire?.start || !work?.start) unknown.push("start date");
  }
  const question =
    hire || work
      ? !hire?.budget || !work?.budget
        ? "Are you open to discussing a paid project?"
        : !hire.start || !work.start
          ? a.intent === "work"
            ? "Is your project ready to start within two weeks?"
            : "Could you start within two weeks?"
          : "Would you consider a small first milestone?"
      : "Would you be open to a short pilot together?";
  return { agreed, unknown, question };
}

const aliases: Record<string, string[]> = {
  audit: [
    "auditing",
    "auditor",
    "audits",
    "auditors",
    "review",
    "reviewer",
    "security",
    "аудит",
    "аудитора",
    "аудитор",
    "проверка",
    "проверку",
    "безопасность",
  ],
  contract: [
    "contracts",
    "smart-contract",
    "smart-contracts",
    "контракты",
    "контрактов",
    "контракта",
    "контракт",
    "смарт-контрактов",
    "смарт-контракты",
  ],
  wallet: ["wallets", "кошелек", "кошелёк", "кошелька", "кошельков", "кошельки"],
  integration: ["integrating", "integrations", "integrate", "connecting", "интеграции", "интеграцию", "интеграция"],
  payment: ["payments", "payouts", "платежи", "платежей", "платежные", "платёжные", "выплаты"],
  design: ["designer", "designers", "designing", "дизайн", "дизайна", "дизайнер", "дизайнера", "ux", "ui"],
  engineer: [
    "engineers",
    "developer",
    "developers",
    "dev",
    "программист",
    "разработчик",
    "разработчика",
    "инженера",
    "инженер",
  ],
  founder: ["founders", "основатель", "основателя", "фаундер", "фаундера"],
  funded: ["paid", "paying", "оплачиваемый", "оплачиваемые"],
  project: ["projects", "проект", "проекта", "проекты", "проектов"],
  mobile: ["мобильный", "мобильного", "мобильных", "мобильное"],
  launch: ["launches", "launched", "launching", "запуск", "запуска"],
  marketing: ["marketer", "marketers", "маркетинг", "маркетолога", "маркетолог"],
  agent: ["agents", "агент", "агентов", "агента"],
  solidity: ["солидити"],
  frontend: ["front-end", "фронтенд", "фронтенда"],
  backend: ["back-end", "бэкенд", "бэкенда"],
  ai: ["ии"],
  javascript: ["js"],
  typescript: ["ts"],
  react: ["reactjs", "реакт"],
  nodejs: ["node-js"],
  "c++": ["cpp"],
  "c#": ["csharp"],
};
const terms = new Map(Object.entries(aliases).flatMap(([key, values]) => values.map((v) => [v, key] as const)));
const stop = new Set(
  [
    "the and for with that this from your you are was who has looking need needs want find someone people team teams",
    "seeking building build work working arc usdc app apps crypto can could should would will have our their any all",
    "get into open about help offer offers provide great like make anything",
    "для хочу мне или под ищу нужен нужна нужны над ищем могу делаю предлагаю опыт есть",
  ]
    .join(" ")
    .split(" "),
);
const broad = new Set(["project", "funded", "launch", "mobile", "smart", "agent", "engineer", "founder"]);
// Drop negated clauses instead of treating a refusal as positive evidence.
const negation =
  /(?:^|[\s,:;])(?:not(?! only)|no|never|cannot|can't|don't|won't|isn't|doesn't|refuse|without|не(?! только)|нет|без)\s+[^,.;!?\n]*/giu;
export function topics(input: string) {
  const words =
    privateText(input)
      .replaceAll("[private]", " ")
      .normalize("NFKC")
      .toLowerCase()
      .replace(/[’‘]/g, "'")
      .replace(/\b(node|react|next|vue)\.js\b/g, "$1js")
      .replace(
        /(ux|ui|веб|web|product|frontend|backend|фронтенд|бэкенд|реакт|react|solidity|солидити)-(?=design|дизайн|разработ|developer)/g,
        "$1 ",
      )
      .replace(/\s+(?:but|however|но|зато)\s+/g, ", ")
      .replace(negation, " ")
      .match(/\bc(?:\+\+|#)|[\p{L}\d]+(?:-[\p{L}\d]+)*/gu) ?? [];
  return [
    ...new Set(
      words
        .map((w) => terms.get(w) ?? w)
        .filter((w) => (w.length > 2 || w === "ai" || w === "c#") && !stop.has(w) && !/^\d+$/.test(w)),
    ),
  ].slice(0, 64);
}
export function shared(a: string[], b: string[]) {
  const set = new Set(b);
  return [...new Set(a.filter((t) => set.has(t)))];
}
export function evidence(seek: string[], offer: string[]) {
  const hits = shared(seek, offer);
  const coverage = hits.length / Math.max(1, seek.length);
  const strong = hits.some((t) => !broad.has(t));
  // A single named specialty can satisfy "React developer". A generic role never suffices.
  const specific = seek.filter((t) => !broad.has(t));
  return { hits, coverage, passes: strong && coverage >= 0.33 && (hits.length >= 2 || specific.length === 1) };
}
export type Suggestion = {
  portrait: import("viem").Hash;
  id: string;
  role: string;
  offer: string;
  why: string;
  reciprocal: string;
  agreed: string[];
  unknown: string[];
  question: string;
  asked: boolean;
  answer: Answer | null;
  method: "model" | "topics" | "mixed";
};
export type Answer = "yes" | "no" | "discuss";
export type Check = { id: string; role: string; offer: string; question: string; answer: Answer | null };
export type Discovery = {
  suggestions: Suggestion[];
  checks: Check[];
  rewards: { id: string; brief: string; amountUsdc: string; funded: boolean }[];
  outcomes: { sent: number; mutual: number; paid: number };
};
