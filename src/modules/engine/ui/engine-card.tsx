import { Button } from "@/components/ui/button";
import type { Command, EngineStatus } from "../contract";
import { newer } from "../models/release";

type Props = { name: string; state: EngineStatus; busy: boolean; run: (action: Command) => void };

export function EngineCard({ name, state, busy, run }: Props) {
  const { current, previous, latest, system } = state;
  const upToDate = current && latest && !newer(latest, current);
  return (
    <section className="aiw-panel">
      <div className="aiw-panel-head flex-wrap justify-between">
        <h2 className="break-words text-sm font-semibold">{name}</h2>
        <span className="text-xs text-muted-foreground">{system}</span>
      </div>
      <div className="aiw-panel-body space-y-4">
        <dl className="grid gap-3 text-sm sm:grid-cols-2">
          <div><dt className="text-muted-foreground">На машине</dt>
            <dd className="font-semibold">{current ?? "Не установлено"}</dd></div>
          <div><dt className="text-muted-foreground">Стабильный выпуск</dt>
            <dd className="font-semibold">{latest ?? "Ещё не проверяли"}</dd></div>
        </dl>
        <p className="text-sm text-muted-foreground">
          Источник: lee-to/ai-workspace на GitHub. BB проверит контрольную сумму и версию перед переключением.
          Установка не открывает доступ к файлам проектов.
        </p>
        <div className="flex flex-wrap gap-2">
          <Button className="aiw-accent" disabled={busy || !!upToDate} onClick={() => run("install")}>
            {!current ? "Установить" : upToDate ? "Обновление не требуется" : "Обновить"}
          </Button>
          <Button variant="outline" className="aiw-raised" disabled={busy} onClick={() => run("check")}>
            Проверить обновления
          </Button>
          {previous && <Button variant="ghost" disabled={busy} onClick={() => run("rollback")}>
            Вернуть {previous}
          </Button>}
        </div>
      </div>
    </section>
  );
}
