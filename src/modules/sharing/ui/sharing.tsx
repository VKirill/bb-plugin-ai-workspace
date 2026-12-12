import { useState } from "react";
import { Button } from "@/components/ui/button";
import type { Action, View } from "../../workspace/contract";
import type { Change } from "../models/state";

const control = "aiw-raised block w-full min-w-0 rounded-lg p-2";
const row = "flex flex-wrap items-center justify-between gap-2 break-all";

export function Sharing({ view, busy, run }: { view: View; busy: boolean; run: (a: Action) => Promise<boolean> }) {
  const [label, setLabel] = useState("");
  const [content, setContent] = useState("");
  const [impact, setImpact] = useState<number>();
  const { state, network, key, revision } = view;
  if (!state || !network) return null;
  const name = (id: string) => {
    const peer = network.peers.find(p => p.key === id);
    return peer ? peer.name + " · " + id.slice(-6) : id;
  };
  const change = async (change: Change) => {
    setImpact(change.type === "impact" ? change.id : undefined);
    return run({ type: "manage", key, revision, change });
  };
  const outgoing = network.links.filter(l => l.from === key);
  const incoming = network.links.filter(l => l.to === key);
  const available = network.peers.filter(p => p.key !== key && !outgoing.some(l => l.to === p.key));

  return <fieldset disabled={busy} className="min-w-0 space-y-3">
    <legend className="font-semibold">{name(key)}</legend>
    {state.shared.map(f => <div key={f.path} className={row}>
      <span>{f.path}{view.files.some(d => d.path === f.path && d.digest === f.digest) ? "" : " · старая копия"}</span>
      <Button size="sm" variant="outline" onClick={() => change({ type: "revoke", path: f.path })}>Закрыть доступ</Button>
    </div>)}
    <details className="aiw-card space-y-2 p-3">
      <summary className="cursor-pointer font-medium">Группы · {state.groups.length}</summary>
      <p>Участники группы увидят опубликованные документы и заметки проекта.</p>
      {state.groups.map(group => <div key={group} className={row}>{group}
        <Button size="sm" variant="ghost" onClick={() => change({ type: "leave", group })}>Выйти</Button>
      </div>)}
      <form aria-label="Вступить в группу" className="space-y-2" onSubmit={e => {
        e.preventDefault();
        void change({ type: "join", group: String(new FormData(e.currentTarget).get("group")) });
      }}>
        <label>Новая или существующая группа<input className={control} name="group" required maxLength={48} /></label>
        <Button size="sm" type="submit">Вступить или создать</Button>
      </form>
    </details>
    <details className="aiw-card space-y-2 p-3">
      <summary className="cursor-pointer font-medium">Заметки проекта · {state.notes.length}</summary>
      {state.notes.map(n => <article key={n.label} className="space-y-1 break-words">
        <h3 className="font-medium">{n.label}</h3>
        <p className="whitespace-pre-wrap">{n.content}</p>
        <Button size="sm" variant="outline" onClick={() => { setLabel(n.label); setContent(n.content); }}>Править</Button>
        <Button size="sm" variant="ghost" onClick={() => change({ type: "forget", label: n.label })}>Убрать</Button>
      </article>)}
      <form aria-label="Заметка проекта" className="space-y-2" onSubmit={e => {
        e.preventDefault();
        void change({ type: "note", note: { label, content } }).then(ok => { if (ok) { setLabel(""); setContent(""); } });
      }}>
        <label>Заголовок<input className={control} required maxLength={80} value={label} onChange={e => setLabel(e.target.value)} /></label>
        <label>Текст<textarea className={control} required maxLength={4000} value={content} onChange={e => setContent(e.target.value)} /></label>
        <Button size="sm" type="submit">{state.notes.some(n => n.label === label.trim()) ? "Заменить заметку" : "Опубликовать заметку"}</Button>
      </form>
    </details>
    <details className="aiw-card space-y-2 p-3">
      <summary className="cursor-pointer font-medium">Карта зависимостей · {network.links.length}</summary>
      <p>Стрелка указывает на проект, от которого зависит другой проект.</p>
      {incoming.map(l => <p key={l.id}>{name(l.from)} → {name(key)}</p>)}
      {outgoing.map(l => <div key={l.id} className={row}>
        {name(key)} → {name(l.to)}
        <Button size="sm" variant="ghost" onClick={() => change({ type: "unlink", id: l.id })}>Убрать связь</Button>
      </div>)}
      {available.length ? <form aria-label="Добавить зависимость" className="space-y-2" onSubmit={e => {
        e.preventDefault();
        void change({ type: "link", target: String(new FormData(e.currentTarget).get("target")) });
      }}>
        <label>Этот проект зависит от<select className={control} name="target" required>
          <option value="">Выберите проект</option>
          {available.map(p => <option key={p.key} value={p.key}>{name(p.key)}</option>)}
        </select></label>
        <Button size="sm" type="submit">Связать</Button>
      </form> : <p>Нет других подключённых проектов для связи.</p>}
    </details>
    <details className="aiw-card space-y-2 p-3">
      <summary className="cursor-pointer font-medium">События · {network.events.length}</summary>
      <form aria-label="Новое событие" className="space-y-2" onSubmit={e => {
        e.preventDefault();
        void change({ type: "announce", title: String(new FormData(e.currentTarget).get("title")) });
      }}>
        <label>Что изменилось<input className={control} name="title" required maxLength={80} /></label>
        <Button size="sm" type="submit">Сообщить об изменении</Button>
      </form>
      {network.events.map(e => <article key={e.id} className="space-y-1 break-words border-t pt-2">
        <p>{name(e.source)} · {e.title} · {e.open ? "Открыто" : "Закрыто"}</p>
        <Button size="sm" variant="outline" onClick={() => change({ type: "impact", id: e.id })}>Кого затронуло</Button>
        {e.open && e.source === key && <Button size="sm" variant="ghost" onClick={() => change({ type: "close", id: e.id })}>Закрыть событие</Button>}
        {impact === e.id && !busy && <p role="status">{network.affected.map(name).join(", ") || "Другие проекты не затронуты."}</p>}
      </article>)}
    </details>
  </fieldset>;
}
