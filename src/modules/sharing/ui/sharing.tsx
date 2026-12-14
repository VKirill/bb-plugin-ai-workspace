import { useState } from "react";
import { Button } from "@/components/ui/button";
import type { Action, View } from "../../workspace/contract";
import type { Change } from "../models/state";

const row = "flex flex-wrap items-center justify-between gap-2 break-all py-2";

export function Sharing({ view, impact, busy, run }: {
  view: View; impact?: number; busy: boolean; run: (a: Action) => Promise<boolean>;
}) {
  const [label, setLabel] = useState("");
  const [content, setContent] = useState("");
  const { state, network, key, revision } = view;
  if (!state || !network) return null;
  const name = (id: string) => {
    const peer = network.peers.find(p => p.key === id);
    return peer ? peer.name + " · " + id.slice(-6) : id;
  };
  const change = (change: Change) => run({ type: "manage", key, revision, change });
  const outgoing = network.links.filter(l => l.from === key);
  const incoming = network.links.filter(l => l.to === key);
  const available = network.peers.filter(p => p.key !== key && !outgoing.some(l => l.to === p.key));

  return (
    <fieldset disabled={busy} className="min-w-0 space-y-4 border-t border-border/70 pt-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <legend className="font-mono text-xs font-semibold text-foreground">{name(key)}</legend>
        <span className="aiw-pill aiw-pill-muted">Открыто снимков: {state.shared.length}</span>
      </div>

      {state.shared.length > 0 && (
        <div className="divide-y divide-border/60 rounded-[12px] border border-border/70 px-3">
          {state.shared.map(f => {
            const stale = !view.files.some(d => d.path === f.path && d.digest === f.digest);
            return (
              <div key={f.path} className={row}>
                <div className="flex min-w-0 flex-wrap items-center gap-2">
                  <span className="font-mono text-xs text-foreground">{f.path}</span>
                  {stale && <span className="aiw-pill aiw-pill-warning">старая копия</span>}
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  className="aiw-raised h-7 px-2.5 text-xs"
                  onClick={() => change({ type: "revoke", path: f.path })}
                >
                  Закрыть доступ
                </Button>
              </div>
            );
          })}
        </div>
      )}

      <div className="divide-y divide-border/60 rounded-[12px] border border-border/70">
        <details className="aiw-disclosure p-3">
          <summary className="text-sm font-medium text-foreground">
            <span>Группы · {state.groups.length}</span>
          </summary>
          <div className="mt-3 space-y-3">
            <p className="text-xs text-muted-foreground">
              Участники группы увидят опубликованные документы и заметки проекта.
            </p>
            {state.groups.length > 0 && (
              <div className="divide-y divide-border/60 rounded-[10px] border border-border/60 px-3">
                {state.groups.map(group => (
                  <div key={group} className={row}>
                    <span className="font-mono text-xs text-foreground">{group}</span>
                    <Button size="sm" variant="ghost" className="h-7 px-2 text-xs" onClick={() => change({ type: "leave", group })}>
                      Выйти
                    </Button>
                  </div>
                ))}
              </div>
            )}
            <form
              aria-label="Вступить в группу"
              className="flex flex-wrap items-end gap-2"
              onSubmit={e => {
                e.preventDefault();
                void change({ type: "join", group: String(new FormData(e.currentTarget).get("group")) });
              }}
            >
              <label className="min-w-0 flex-1 basis-48 space-y-1.5">
                <span className="text-xs font-medium text-muted-foreground">Новая или существующая группа</span>
                <input className="aiw-input" name="group" required maxLength={48} placeholder="Например: backend" />
              </label>
              <Button size="sm" variant="outline" className="aiw-raised h-9 px-3.5" type="submit">
                Вступить или создать
              </Button>
            </form>
          </div>
        </details>

        <details className="aiw-disclosure p-3">
          <summary className="text-sm font-medium text-foreground">
            <span>Заметки проекта · {state.notes.length}</span>
          </summary>
          <div className="mt-3 space-y-3">
            {state.notes.length > 0 && (
              <div className="divide-y divide-border/60 rounded-[10px] border border-border/60 px-3">
                {state.notes.map(n => (
                  <article key={n.label} className="space-y-2 py-2.5 break-words">
                    <h3 className="text-xs font-semibold text-foreground">{n.label}</h3>
                    <p className="whitespace-pre-wrap text-xs leading-relaxed text-muted-foreground">{n.content}</p>
                    <div className="flex flex-wrap items-center gap-2">
                      <Button
                        size="sm"
                        variant="outline"
                        className="aiw-raised h-7 px-2.5 text-xs"
                        onClick={() => { setLabel(n.label); setContent(n.content); }}
                      >
                        Править
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-7 px-2 text-xs"
                        onClick={() => change({ type: "forget", label: n.label })}
                      >
                        Убрать
                      </Button>
                    </div>
                  </article>
                ))}
              </div>
            )}
            <form
              aria-label="Заметка проекта"
              className="space-y-2.5"
              onSubmit={e => {
                e.preventDefault();
                void change({ type: "note", note: { label, content } }).then(ok => {
                  if (ok) { setLabel(""); setContent(""); }
                });
              }}
            >
              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-muted-foreground">Заголовок</span>
                <input className="aiw-input" required maxLength={80} value={label} onChange={e => setLabel(e.target.value)} />
              </label>
              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-muted-foreground">Текст</span>
                <textarea className="aiw-input min-h-20" required maxLength={4000} value={content} onChange={e => setContent(e.target.value)} />
              </label>
              <Button size="sm" variant="outline" className="aiw-raised" type="submit">
                {state.notes.some(n => n.label === label.trim()) ? "Заменить заметку" : "Опубликовать заметку"}
              </Button>
            </form>
          </div>
        </details>

        <details className="aiw-disclosure p-3">
          <summary className="text-sm font-medium text-foreground">
            <span>Карта зависимостей · {network.links.length}</span>
          </summary>
          <div className="mt-3 space-y-3">
            <p className="text-xs text-muted-foreground">
              Стрелка указывает на проект, от которого зависит другой проект.
            </p>
            {(incoming.length > 0 || outgoing.length > 0) && (
              <div className="divide-y divide-border/60 rounded-[10px] border border-border/60 px-3">
                {incoming.map(l => (
                  <p key={l.id} className="py-2 font-mono text-xs text-muted-foreground">
                    {name(l.from)} → {name(key)}
                  </p>
                ))}
                {outgoing.map(l => (
                  <div key={l.id} className={row}>
                    <span className="font-mono text-xs text-foreground">{name(key)} → {name(l.to)}</span>
                    <Button size="sm" variant="ghost" className="h-7 px-2 text-xs" onClick={() => change({ type: "unlink", id: l.id })}>
                      Убрать связь
                    </Button>
                  </div>
                ))}
              </div>
            )}
            {available.length ? (
              <form
                aria-label="Добавить зависимость"
                className="flex flex-wrap items-end gap-2"
                onSubmit={e => {
                  e.preventDefault();
                  void change({ type: "link", target: String(new FormData(e.currentTarget).get("target")) });
                }}
              >
                <label className="min-w-0 flex-1 basis-52 space-y-1.5">
                  <span className="text-xs font-medium text-muted-foreground">Этот проект зависит от</span>
                  <select className="aiw-select" name="target" required>
                    <option value="">Выберите проект</option>
                    {available.map(p => <option key={p.key} value={p.key}>{name(p.key)}</option>)}
                  </select>
                </label>
                <Button size="sm" variant="outline" className="aiw-raised h-9 px-3.5" type="submit">
                  Связать
                </Button>
              </form>
            ) : (
              <p className="text-xs text-muted-foreground">Нет других подключённых проектов для связи.</p>
            )}
          </div>
        </details>

        <details className="aiw-disclosure p-3">
          <summary className="text-sm font-medium text-foreground">
            <span>События · {network.events.length}</span>
          </summary>
          <div className="mt-3 space-y-3">
            <form
              aria-label="Новое событие"
              className="flex flex-wrap items-end gap-2"
              onSubmit={e => {
                e.preventDefault();
                void change({ type: "announce", title: String(new FormData(e.currentTarget).get("title")) });
              }}
            >
              <label className="min-w-0 flex-1 basis-52 space-y-1.5">
                <span className="text-xs font-medium text-muted-foreground">Что изменилось</span>
                <input className="aiw-input" name="title" required maxLength={80} placeholder="Например: обновили схему webhook" />
              </label>
              <Button size="sm" variant="outline" className="aiw-raised h-9 px-3.5" type="submit">
                Сообщить об изменении
              </Button>
            </form>
            {network.events.length > 0 && (
              <div className="divide-y divide-border/60 rounded-[10px] border border-border/60 px-3">
                {network.events.map(e => (
                  <article key={e.id} className="space-y-2 py-2.5 break-words">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-mono text-muted-foreground">{name(e.source)}</span>
                      <span className="font-medium text-foreground">{e.title}</span>
                      <span className={e.open ? "aiw-pill aiw-pill-info" : "aiw-pill aiw-pill-muted"}>
                        {e.open ? "Открыто" : "Закрыто"}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <Button
                        size="sm"
                        variant="outline"
                        className="aiw-raised h-7 px-2.5 text-xs"
                        onClick={() => change({ type: "impact", id: e.id })}
                      >
                        Кого затронуло
                      </Button>
                      {e.open && e.source === key && (
                        <Button
                          size="sm"
                          variant="ghost"
                          className="h-7 px-2 text-xs"
                          onClick={() => change({ type: "close", id: e.id })}
                        >
                          Закрыть событие
                        </Button>
                      )}
                    </div>
                    {impact === e.id && !busy && (
                      <p role="status" className="text-xs text-muted-foreground">
                        {network.affected.map(name).join(", ") || "Другие проекты не затронуты."}
                      </p>
                    )}
                  </article>
                ))}
              </div>
            )}
          </div>
        </details>
      </div>
    </fieldset>
  );
}
