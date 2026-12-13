import { useCallback, useEffect, useId, useRef, useState } from "react";
import { useRpc } from "@get-bb/plugin-sdk/app";
import { Button } from "@/components/ui/button";
import type { contract } from "../../machines/contract";
import type { Mode } from "../contract";

export function Access({ threadId }: { threadId: string }) {
  const rpc = useRpc<typeof contract>();
  const id = useId();
  const request = useRef(0);
  const [mode, setMode] = useState<Mode | "pending" | "unknown">("pending");

  const refresh = useCallback(async (next?: Mode) => {
    const current = ++request.current;
    setMode("pending");
    try {
      const confirmed = await rpc.call("access", next ? { threadId, mode: next } : { threadId });
      if (request.current === current) setMode(confirmed);
    } catch {
      // A timeout does not tell us whether the server saved the change.
      if (request.current === current) setMode("unknown");
    }
  }, [rpc, threadId]);

  useEffect(() => {
    void refresh();
    return () => { request.current++; };
  }, [refresh]);

  return <div className="space-y-2 p-2 text-sm">
    {mode === "pending" ? <p role="status">Проверяю доступ…</p> : mode === "unknown" ? <>
      <p role="alert">Доступ неизвестен. Агент по-прежнему может читать ранее открытые материалы.</p>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant="outline" onClick={() => refresh()}>Повторить</Button>
        <Button size="sm" onClick={() => refresh("off")}>Отключить доступ</Button>
      </div>
    </> : <>
      <label htmlFor={id}>Чтение в этом чате</label>
      <select id={id} className="aiw-raised ml-2 rounded-lg p-1" value={mode}
        onChange={e => refresh(e.target.value as Mode)}>
        <option value="all">Все одобренные проекты (все машины)</option>
        <option value="groups">Проект и группы (все машины)</option>
        <option value="project">Только этот проект</option>
        <option value="off">Выключено</option>
      </select>
    </>}
    <p>Агент читает только одобренные документы и заметки. Машины не в сети отдаются из кэша сервера BB.</p>
  </div>;
}
