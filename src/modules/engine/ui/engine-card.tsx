import { Button } from "@/components/ui/button";
import type { Command, EngineStatus } from "../contract";
import { MIN_ENGINE_VERSION, newer } from "../models/release";

type Props = { name: string; state: EngineStatus; busy: boolean; run: (action: Command) => void };

export function EngineCard({ name, state, busy, run }: Props) {
  const { current, previous, latest, system, systemInstall } = state;
  const upToDate = current && latest && !newer(latest, current);
  return (
    <section className="aiw-panel">
      <div className="aiw-panel-head flex-wrap justify-between">
        <h2 className="break-words text-sm font-medium text-foreground">{name}</h2>
        <span className="aiw-pill aiw-pill-muted font-mono">{system}</span>
      </div>
      <div className="aiw-panel-body space-y-4">
        <dl className="aiw-kv-grid">
          <div className="aiw-inset flex flex-col gap-1.5 p-3">
            <dt className="text-xs text-muted-foreground">Изолированная копия BB</dt>
            <dd className="flex items-center gap-2">
              {current ? (
                <span className="aiw-pill aiw-pill-success font-mono tabular-nums">{current}</span>
              ) : (
                <span className="aiw-pill aiw-pill-muted">Не установлена</span>
              )}
            </dd>
          </div>
          <div className="aiw-inset flex flex-col gap-1.5 p-3">
            <dt className="text-xs text-muted-foreground">Стабильный выпуск</dt>
            <dd className="flex items-center gap-2">
              {latest ? (
                <span className="aiw-pill aiw-pill-info font-mono tabular-nums">{latest}</span>
              ) : (
                <span className="text-xs font-medium text-muted-foreground">Ещё не проверяли</span>
              )}
            </dd>
          </div>
        </dl>

        {systemInstall && (
          <div role="note" className="aiw-inset space-y-1.5 p-3 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <span className={systemInstall.compatible ? "aiw-pill aiw-pill-info" : "aiw-pill aiw-pill-warning"}>
                В системе найден ai-workspace {systemInstall.version} ({systemInstall.location})
              </span>
            </div>
            <p className="leading-relaxed text-muted-foreground">
              {systemInstall.compatible
                ? "Плагин BB использует отдельную изолированную копию и свою базу данных, чтобы не менять ваш PATH и глобальную базу."
                : `Плагину BB нужна отдельная изолированная копия версии ${MIN_ENGINE_VERSION}+ со своей базой — системная программа, PATH и глобальная база не изменяются.`}
            </p>
          </div>
        )}

        <p className="text-xs leading-relaxed text-muted-foreground">
          Источник: lee-to/ai-workspace на GitHub. BB ставит отдельную изолированную копию в папку плагина,
          проверяет контрольную сумму и версию, не меняет системный PATH, глобальную базу и не открывает доступ к файлам проектов.
        </p>

        <div className="flex flex-wrap items-center gap-2 pt-0.5">
          <Button size="sm" className="aiw-accent" disabled={busy || !!upToDate} onClick={() => run("install")}>
            {!current ? "Установить в BB" : upToDate ? "Обновление не требуется" : "Обновить"}
          </Button>
          <Button size="sm" variant="outline" className="aiw-raised" disabled={busy} onClick={() => run("check")}>
            Проверить обновления
          </Button>
          {previous && (
            <Button size="sm" variant="ghost" disabled={busy} onClick={() => run("rollback")}>
              Вернуть {previous}
            </Button>
          )}
        </div>
      </div>
    </section>
  );
}
