import { useEffect, useState } from "react";
import { useRpc } from "@get-bb/plugin-sdk/app";
import type { contract } from "../../machines/contract";
import type { Mode } from "../contract";

export function Access({ threadId }: { threadId: string }) {
  const rpc = useRpc<typeof contract>();
  const [mode, setMode] = useState<Mode>("off");
  const [busy, setBusy] = useState(true);
  const [error, show] = useState("");
  useEffect(() => {
    let active = true;
    rpc.call("access", { threadId }).then(result => { if (active) setMode(result); })
      .catch(() => { if (active) show("Не удалось получить настройки чата."); })
      .finally(() => { if (active) setBusy(false); });
    return () => { active = false; };
  }, [rpc, threadId]);

  async function update(next: Mode) {
    setBusy(true);
    show("");
    try { setMode(await rpc.call("access", { threadId, mode: next })); }
    catch { show("Не удалось изменить доступ. Проверьте подключение папки и машины в AI Workspace."); }
    finally { setBusy(false); }
  }
  return <div className="space-y-2 p-2 text-sm">
    <label>Чтение в этом чате
      <select disabled={busy} className="aiw-raised ml-2 rounded-lg p-1" value={mode}
        onChange={e => update(e.target.value as Mode)}>
        <option value="off">Выключено</option>
        <option value="project">Только этот проект</option>
        <option value="groups">Проект и его группы</option>
      </select>
    </label>
    <p>Агент сможет по запросу читать только открытые документы и заметки на этой машине.</p>
    {error && <p role="alert">{error}</p>}
  </div>;
}
