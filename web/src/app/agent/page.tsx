"use client";

import { useLocale } from "@/components/LocaleProvider";

export default function AgentPage() {
  const { t, locale } = useLocale();
  return (
    <div className="space-y-4">
      <h1 className="text-3xl font-semibold">{t.agentTitle}</h1>
      <p className="max-w-2xl text-sm text-white/70">{t.agentBody}</p>
      <pre className="overflow-x-auto rounded-3xl border border-white/10 bg-black/40 p-4 text-xs text-white/80">
{`cd service
npm install
PAIRC_API_URL=http://127.0.0.1:3000 npm start`}
      </pre>
      <p className="text-sm text-white/55">
        {locale === "ru"
          ? "Сервер говорит по MCP через stdio. Профиль и переговоры остаются в приложении Pairc; ассистент только вызывает инструменты."
          : "The server speaks MCP over stdio. Profiles and negotiation stay in the Pairc app; the assistant only calls tools."}
      </p>
    </div>
  );
}
