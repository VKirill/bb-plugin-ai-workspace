import { useCallback, useEffect, useRef, useState } from "react";
import { useRpc } from "@get-bb/plugin-sdk/app";
import { Button } from "@/components/ui/button";
import type { Machine, contract } from "../contract";
import type { Command, EngineStatus } from "../../engine/contract";
import { Projects } from "../../workspace/ui/projects";
import { EngineCard } from "../../engine/ui/engine-card";

const progress = {
  status: "Читаю сведения о машине…",
  check: "Проверяю выпуски на GitHub…",
  install: "Проверяю выпуск и устанавливаю оригинальную сборку…",
  rollback: "Проверяю предыдущую версию…",
};

export function WorkspacePage() {
  const rpc = useRpc<typeof contract>();
  const [machines, setMachines] = useState<Machine[]>([]);
  const [selected, select] = useState<Machine | null>(null);
  const [state, setState] = useState<EngineStatus | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, report] = useState("");
  const request = useRef(0);

  const refresh = useCallback(async () => {
    const id = ++request.current;
    setBusy(true);
    select(null);
    setState(null);
    report("Загружаю список машин…");
    try {
      const list = await rpc.call("machines", null);
      if (request.current !== id) return;
      setMachines(list);
      report(list.length ? "Выберите машину для управления AI Workspace." : "В BB пока нет постоянных машин.");
    } catch (error) {
      if (request.current === id) report(String(error));
    } finally {
      if (request.current === id) setBusy(false);
    }
  }, [rpc]);

  useEffect(() => {
    void refresh();
    return () => { request.current++; };
  }, [refresh]);

  async function run(machine: Machine, action: Command) {
    const id = ++request.current;
    select(machine);
    if (action === "status") setState(null);
    setBusy(true);
    report(progress[action]);
    try {
      const next = await rpc.call("engine", { hostId: machine.id, action });
      if (id !== request.current) return;
      setState(next);
      report(action === "install" || action === "rollback"
        ? "Активная версия на машине «" + machine.name + "»: " + next.current + "."
        : action === "check" ? "Проверка завершена." : "");
    } catch (error) {
      if (id === request.current) report(String(error));
    } finally {
      if (id === request.current) setBusy(false);
    }
  }

  const onlineCount = machines.filter(m => m.online).length;

  return (
    <div data-bb-plugin="ai-workspace" className="aiw-shell h-full overflow-y-auto">
      <div className="mx-auto max-w-4xl space-y-5 p-4 sm:p-6">
        <header className="aiw-strip flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0 space-y-0.5">
            <h1 className="text-xl font-medium tracking-tight text-foreground">AI Workspace</h1>
            <p className="text-xs text-muted-foreground">
              Изолированное ядро и сквозная база знаний по машинам BB
            </p>
          </div>
          <Button size="sm" variant="outline" className="aiw-raised" disabled={busy} onClick={refresh}>
            Обновить список
          </Button>
        </header>

        <section className="aiw-panel">
          <div className="aiw-panel-head justify-between">
            <h2 className="text-sm font-medium text-foreground">Машины</h2>
            {machines.length > 0 && (
              <span className="aiw-pill aiw-pill-muted font-mono tabular-nums">
                в сети: {onlineCount}/{machines.length}
              </span>
            )}
          </div>
          <div className="aiw-panel-body">
            {machines.length > 0 ? (
              <div className="aiw-seg" role="group" aria-label="Машины BB">
                {machines.map(machine => {
                  const active = selected?.id === machine.id;
                  return (
                    <button
                      key={machine.id}
                      type="button"
                      className="aiw-seg-item max-w-full whitespace-normal break-words text-left"
                      aria-pressed={active}
                      disabled={busy || !machine.online}
                      onClick={() => run(machine, "status")}
                    >
                      <span
                        className={machine.online ? "aiw-dot aiw-dot-online" : "aiw-dot aiw-dot-offline"}
                        aria-hidden="true"
                      />
                      <span>{machine.name}{machine.online ? "" : " · не в сети"}</span>
                    </button>
                  );
                })}
              </div>
            ) : (
              <p className="text-xs text-muted-foreground">В BB пока нет подключённых постоянных машин.</p>
            )}
          </div>
        </section>

        {message && (
          <p role="status" aria-live="polite" className="break-words px-1 text-xs text-muted-foreground">
            {message}
          </p>
        )}

        {selected && state && (
          <EngineCard
            name={selected.name}
            state={state}
            busy={busy}
            run={action => run(selected, action)}
          />
        )}
        {selected && state?.current && <Projects key={selected.id} hostId={selected.id} />}
      </div>
    </div>
  );
}
