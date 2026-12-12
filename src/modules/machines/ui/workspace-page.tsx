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

  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto max-w-3xl space-y-5 p-4 sm:p-8">
        <header className="space-y-1">
          <h1 className="text-xl font-semibold">AI Workspace</h1>
          <p className="text-sm text-muted-foreground">Управление оригинальной программой на машинах BB</p>
        </header>
        <section className="aiw-panel">
          <div className="aiw-panel-head justify-between">
            <h2 className="text-sm font-semibold">Машины</h2>
            <Button size="sm" variant="ghost" disabled={busy} onClick={refresh}>Обновить список</Button>
          </div>
          <div className="aiw-panel-body flex flex-wrap gap-2">
            {machines.map(machine => (
              <Button key={machine.id} variant={selected?.id === machine.id ? "default" : "outline"}
                className="h-auto max-w-full whitespace-normal break-words py-2"
                aria-pressed={selected?.id === machine.id} disabled={busy || !machine.online}
                onClick={() => run(machine, "status")}>
                {machine.name}{machine.online ? "" : " · не в сети"}
              </Button>
            ))}
          </div>
        </section>
        <p role="status" aria-live="polite" className="break-words text-sm text-muted-foreground">{message}</p>
        {selected && state && <EngineCard name={selected.name} state={state} busy={busy}
          run={action => run(selected, action)} />}
        {selected && state?.current && <Projects key={selected.id} hostId={selected.id} />}
      </div>
    </div>
  );
}
