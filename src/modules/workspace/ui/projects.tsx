import { useState } from "react";
import { useRpc } from "@get-bb/plugin-sdk/app";
import { Button } from "@/components/ui/button";
import type { contract } from "../../machines/contract";
import { Sharing } from "../../sharing/ui/sharing";
import type { Action, Folder, View } from "../contract";

export function Projects({ hostId }: { hostId: string }) {
  const rpc = useRpc<typeof contract>();
  const [folders, setFolders] = useState<Folder[]>([]);
  const [query, setQuery] = useState("");
  const [folderId, select] = useState("");
  const [view, show] = useState<View>();
  const [impact, setImpact] = useState<number>();
  const [busy, setBusy] = useState(false);
  const [message, report] = useState("");

  const needle = query.trim().toLowerCase();
  const visibleFolders = needle
    ? folders.filter(f => f.name.toLowerCase().includes(needle) || f.id === folderId)
    : folders;

  async function load(action?: Action) {
    setBusy(true);
    setImpact(undefined);
    report("Запрашиваю сведения…");
    try {
      if (!action) {
        const list = await rpc.call("folders", { hostId });
        setFolders(list);
        setQuery("");
        select("");
        show(undefined);
        report(list.length ? "" : "На машине нет доступных папок BB.");
      } else {
        const result = await rpc.call("workspace", { hostId, folderId, action });
        show(result);
        if (action.type === "manage" && action.change.type === "impact") setImpact(action.change.id);
        report(action.type === "register" ? "Папка подключена." : "");
      }
    } catch (error) {
      if (action?.type !== "manage") show(undefined);
      report(String(error));
      return false;
    } finally { setBusy(false); }
    return true;
  }

  return (
    <section className="aiw-panel text-sm">
      <div className="aiw-panel-head flex-wrap justify-between">
        <h2 className="text-sm font-medium text-foreground">Проекты</h2>
        <Button size="sm" variant="outline" className="aiw-raised" disabled={busy} onClick={() => load()}>
          {folders.length ? "Обновить папки" : "Показать папки BB"}
        </Button>
      </div>
      <div className="aiw-panel-body space-y-4">
        {folders.length ? (
          <div className="space-y-3">
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-muted-foreground">Поиск папки или пути</span>
              <input
                className="aiw-input"
                type="search"
                disabled={busy}
                placeholder="Например: ai-workspace или selfystudio"
                value={query}
                onChange={event => setQuery(event.target.value)}
              />
            </label>
            <div className="flex flex-wrap items-end gap-2">
              <label className="min-w-0 flex-1 basis-56 space-y-1.5">
                <span className="text-xs font-medium text-muted-foreground">
                  Папка или рабочая копия ({visibleFolders.length} из {folders.length})
                </span>
                <select
                  className="aiw-select"
                  disabled={busy}
                  value={folderId}
                  onChange={event => { select(event.target.value); show(undefined); report(""); }}
                >
                  <option value="">Выберите проект</option>
                  {visibleFolders.map(f => <option key={f.id} value={f.id}>{f.name}</option>)}
                </select>
              </label>
              <Button size="sm" className="aiw-accent h-9 px-3.5" disabled={busy || !folderId} onClick={() => load({ type: "preview" })}>
                Проверить папку
              </Button>
            </div>
          </div>
        ) : (
          <p className="text-xs text-muted-foreground">
            Подключайте папки по одной. Доступ к файлам по умолчанию закрыт — каждый снимок одобряется вручную.
          </p>
        )}

        {message && (
          <p role="status" className="break-words text-xs text-muted-foreground">{message}</p>
        )}

        {view && <Documents key={view.key + view.revision} view={view} busy={busy} run={load} />}
        {view?.state && view.network && <Sharing key={view.key} view={view} impact={impact} busy={busy} run={load} />}
      </div>
    </section>
  );
}

function Documents({ view, busy, run }: { view: View; busy: boolean; run: (action: Action) => void }) {
  const [checked, set] = useState<string[]>([]);
  const selected = view.files.filter(f => checked.includes(f.digest + f.path));

  return (
    <fieldset disabled={busy} className="min-w-0 space-y-3 border-t border-border/70 pt-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <legend className="text-sm font-medium text-foreground">
          {view.registered ? "Подключено · документов: " + view.state?.shared.length : "Что открыть для проекта"}
        </legend>
        <span className={view.registered ? "aiw-pill aiw-pill-success" : "aiw-pill aiw-pill-info"}>
          {view.registered ? "Подключён" : "Предпросмотр"}
        </span>
      </div>
      <p className="text-xs leading-relaxed text-muted-foreground">
        Оригинал мог бы открыть отмеченные как «Авто» файлы сам. Здесь доступны только выбранные копии. Проверьте текст на наличие секретов.
      </p>
      {view.files.length > 0 && (
        <div className="divide-y divide-border/60 rounded-[12px] border border-border/70">
          {view.files.map(file => {
            const isCurrent = view.state?.shared.some(f => f.path === file.path && f.digest === file.digest);
            return (
              <div key={file.path} className="space-y-2 p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="flex min-w-0 flex-wrap items-center gap-2">
                    {!view.registered && (
                      <input
                        type="checkbox"
                        className="h-4 w-4 rounded accent-primary"
                        checked={selected.includes(file)}
                        onChange={e => set(e.target.checked
                          ? [...checked, file.digest + file.path]
                          : checked.filter(id => id !== file.digest + file.path))}
                      />
                    )}
                    <span className="break-all font-mono text-xs text-foreground">{file.path}</span>
                    {file.path.startsWith(".ai-factory/") && <span className="aiw-pill aiw-pill-info">AI Factory</span>}
                    {file.implicit && <span className="aiw-pill aiw-pill-neutral">Авто</span>}
                    {view.registered && (
                      <span className={isCurrent ? "aiw-pill aiw-pill-success" : "aiw-pill aiw-pill-muted"}>
                        {isCurrent ? "Копия актуальна" : "Эта версия закрыта"}
                      </span>
                    )}
                  </label>
                  {view.state && !isCurrent && (
                    <Button
                      size="sm"
                      variant="outline"
                      className="aiw-raised h-7 px-2.5 text-xs"
                      onClick={() => run({
                        type: "manage", key: view.key, revision: view.revision,
                        change: { type: "share", file: { path: file.path, digest: file.digest } },
                      })}
                    >
                      Открыть эту версию
                    </Button>
                  )}
                </div>
                <details className="aiw-disclosure">
                  <summary className="text-xs text-muted-foreground hover:text-foreground">Текст файла</summary>
                  <pre className="aiw-inset mt-2 max-h-56 overflow-auto whitespace-pre-wrap break-words p-2.5 font-mono text-xs text-foreground">
                    {file.text}
                  </pre>
                </details>
              </div>
            );
          })}
        </div>
      )}
      {view.skipped.length > 0 && (
        <p className="break-words text-xs text-muted-foreground">
          Нельзя открыть (формат, размер или ссылка): <span className="font-mono">{view.skipped.join(", ")}</span>
        </p>
      )}
      {!view.registered && (
        <Button
          size="sm"
          className="aiw-accent"
          onClick={() => run({
            type: "register", key: view.key, files: selected.map(({ path, digest }) => ({ path, digest })),
          })}
        >
          {selected.length ? "Подключить и открыть: " + selected.length : "Подключить без документов"}
        </Button>
      )}
    </fieldset>
  );
}
