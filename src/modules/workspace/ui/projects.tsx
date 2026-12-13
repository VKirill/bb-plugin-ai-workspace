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

  return <section className="aiw-panel text-sm">
    <div className="aiw-panel-head flex-wrap justify-between">
      <h2 className="font-semibold">Проекты</h2>
      <Button size="sm" variant="outline" disabled={busy} onClick={() => load()}>
        {folders.length ? "Обновить папки" : "Показать папки BB"}
      </Button>
    </div>
    <div className="aiw-panel-body space-y-3">
      {folders.length ? <div className="space-y-2">
        <label className="block">Поиск папки или пути
          <input className="aiw-raised mt-1 block w-full rounded-lg p-2" type="search" disabled={busy}
            placeholder="Например: ai-workspace или selfystudio" value={query}
            onChange={event => setQuery(event.target.value)} />
        </label>
        <div className="flex flex-wrap items-end gap-2">
          <label className="min-w-0 flex-1 basis-52">Папка или рабочая копия ({visibleFolders.length} из {folders.length})
            <select className="aiw-raised mt-1 block w-full rounded-lg p-2" disabled={busy} value={folderId}
              onChange={event => { select(event.target.value); show(undefined); report(""); }}>
              <option value="">Выберите проект</option>
              {visibleFolders.map(f => <option key={f.id} value={f.id}>{f.name}</option>)}
            </select>
          </label>
          <Button size="sm" disabled={busy || !folderId} onClick={() => load({ type: "preview" })}>
            Проверить папку
          </Button>
        </div>
      </div> : <p>Подключайте папки по одной. Доступ к файлам по умолчанию закрыт.</p>}
      <p role="status" className="break-words text-muted-foreground">{message}</p>
      {view && <Documents key={view.key + view.revision} view={view} busy={busy} run={load} />}
      {view?.state && view.network && <Sharing key={view.key} view={view} impact={impact} busy={busy} run={load} />}
    </div>
  </section>;
}

function Documents({ view, busy, run }: { view: View; busy: boolean; run: (action: Action) => void }) {
  const [checked, set] = useState<string[]>([]);
  const selected = view.files.filter(f => checked.includes(f.digest + f.path));
  return <fieldset disabled={busy} className="min-w-0 space-y-2">
    <legend className="font-medium">{view.registered ? "Подключено · документов: " + view.state?.shared.length : "Что открыть для проекта"}</legend>
    <p className="text-muted-foreground">Оригинал мог бы открыть отмеченные как «Авто» файлы сам.
      Здесь доступны только выбранные копии. Проверьте текст на наличие секретов.</p>
    {view.files.map(file => <div key={file.path} className="aiw-card space-y-1 p-2">
      <label className="flex flex-wrap items-center gap-2">
        {!view.registered && <input type="checkbox" checked={selected.includes(file)}
          onChange={e => set(e.target.checked ? [...checked, file.digest + file.path]
            : checked.filter(id => id !== file.digest + file.path))} />}
        <span className="break-all">{file.path}</span>
        {file.path.startsWith(".ai-factory/") && <span className="aiw-pill aiw-pill-info">AI Factory</span>}
        {file.implicit && <span className="aiw-pill aiw-pill-neutral">Авто</span>}
        {view.registered && <span>{view.state?.shared.some(f => f.path === file.path && f.digest === file.digest) ? "Копия актуальна" : "Эта версия закрыта"}</span>}
      </label>
      <details>
        <summary className="cursor-pointer text-muted-foreground">Текст файла</summary>
        <pre className="max-h-56 overflow-auto whitespace-pre-wrap break-words p-2 text-xs">{file.text}</pre>
      </details>
      {view.state && !view.state.shared.some(f => f.path === file.path && f.digest === file.digest) &&
        <Button size="sm" variant="outline" onClick={() => run({
          type: "manage", key: view.key, revision: view.revision,
          change: { type: "share", file: { path: file.path, digest: file.digest } },
        })}>Открыть эту версию</Button>}
    </div>)}
    {view.skipped.length > 0 && <p className="break-words">Нельзя открыть (формат, размер или ссылка): {view.skipped.join(", ")}</p>}
    {!view.registered && <Button size="sm" onClick={() => run({
      type: "register", key: view.key, files: selected.map(({ path, digest }) => ({ path, digest })),
    })}>{selected.length ? "Подключить и открыть: " + selected.length : "Подключить без документов"}</Button>}
  </fieldset>;
}
