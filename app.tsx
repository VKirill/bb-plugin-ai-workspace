import { definePluginApp } from "@get-bb/plugin-sdk/app";
import { WorkspacePage } from "./src/modules/machines/ui/workspace-page";
import { Access } from "./src/modules/agent-context/ui/access";
import "./app.css";

export default definePluginApp(app => {
  app.slots.experimental_threadContextSegment({
    id: "workspace-access", title: "AI Workspace", group: "ai-workspace",
    useVisible: () => true,
    summary: ({ isExpanded, onToggle, toggleRef }) => (
      <button
        ref={toggleRef}
        type="button"
        aria-expanded={isExpanded}
        onClick={onToggle}
        className="inline-flex items-center gap-1.5 rounded-md px-1.5 py-0.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
      >
        <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-timeline-accent" aria-hidden="true" />
        <span>Workspace</span>
      </button>
    ),
    details: ({ isExpanded, threadId, environment }) =>
      isExpanded ? <Access key={threadId + ":" + (environment?.id ?? "any")} threadId={threadId} /> : null,
  });
  app.slots.navPanel({
    id: "workspace", path: "workspace", title: "AI Workspace",
    icon: "Boxes", component: WorkspacePage,
  });
});
