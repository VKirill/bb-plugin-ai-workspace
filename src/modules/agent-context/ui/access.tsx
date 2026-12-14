import { useCallback, useEffect, useId, useRef, useState } from "react";
import { useRpc } from "@get-bb/plugin-sdk/app";
import { Button } from "@/components/ui/button";
import type { contract } from "../../machines/contract";
import type { Mode } from "../contract";

const MODES: ReadonlyArray<{ value: Mode; label: string; hint: string }> = [
  { value: "all", label: "Все машины", hint: "Все одобренные проекты со всех машин BB" },
  { value: "groups", label: "Группы", hint: "Этот проект и общие группы со всех машин" },
  { value: "project", label: "Этот проект", hint: "Только одобренные файлы текущего проекта" },
  { value: "off", label: "Выключено", hint: "Чтение AI Workspace в этом чате отключено" },
];

export function Access({ threadId }: { threadId: string }) {
  const rpc = useRpc<typeof contract>();
  const labelId = useId();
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

  const activeMeta = MODES.find(item => item.value === mode);

  return (
    <div data-bb-plugin="ai-workspace" className="min-w-0 space-y-2.5 px-3 py-2.5 text-xs">
      {mode === "pending" ? (
        <div role="status" className="flex items-center gap-2 text-muted-foreground">
          <span className="aiw-dot aiw-dot-info" aria-hidden="true" />
          <span>Проверяю доступ…</span>
        </div>
      ) : mode === "unknown" ? (
        <div className="aiw-inset flex flex-wrap items-center justify-between gap-2.5 p-2.5">
          <div className="min-w-0 space-y-1">
            <span className="aiw-pill aiw-pill-warning">Доступ неизвестен</span>
            <p role="alert" className="text-xs text-muted-foreground">
              Агент по-прежнему может читать ранее открытые материалы.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <Button size="sm" variant="outline" className="aiw-raised h-7 px-2.5 text-xs" onClick={() => refresh()}>
              Повторить
            </Button>
            <Button size="sm" className="aiw-accent h-7 px-2.5 text-xs" onClick={() => refresh("off")}>
              Отключить доступ
            </Button>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex min-w-0 items-center gap-2">
            <span id={labelId} className="font-medium text-foreground">Чтение в этом чате</span>
            <span className={mode === "off" ? "aiw-pill aiw-pill-muted" : "aiw-pill aiw-pill-success"}>
              {mode === "off" ? "Выключено" : "Активно"}
            </span>
          </div>
          <div role="radiogroup" aria-labelledby={labelId} className="aiw-seg">
            {MODES.map(item => {
              const selected = mode === item.value;
              return (
                <button
                  key={item.value}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  aria-pressed={selected}
                  title={item.hint}
                  className="aiw-seg-item"
                  onClick={() => { if (!selected) void refresh(item.value); }}
                >
                  {item.label}
                </button>
              );
            })}
          </div>
        </div>
      )}
      <p className="leading-relaxed text-muted-foreground">
        {activeMeta ? activeMeta.hint + ". " : ""}
        Агент читает только одобренные документы и заметки · офлайн-машины отдаются из кэша сервера BB.
      </p>
    </div>
  );
}
