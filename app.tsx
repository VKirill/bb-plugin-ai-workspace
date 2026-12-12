import { definePluginApp } from "@get-bb/plugin-sdk/app";
import { WorkspacePage } from "./src/modules/machines/ui/workspace-page";
import { Access } from "./src/modules/agent-context/ui/access";
import "./app.css";

export default definePluginApp(app => {
  app.slots.experimental_threadContextSegment({
    id: "workspace-access", title: "AI Workspace", group: "ai-workspace",
    useVisible: ({ environment }) => !!environment,
    summary: ({ isExpanded, onToggle, toggleRef }) =>
      <button ref={toggleRef} aria-expanded={isExpanded} onClick={onToggle}>Workspace</button>,
    details: ({ isExpanded, threadId, environment }) =>
      isExpanded ? <Access key={threadId + ":" + environment?.id} threadId={threadId} /> : null,
  });
  app.slots.navPanel({
    id: "workspace", path: "workspace", title: "AI Workspace",
    icon: "Boxes", component: WorkspacePage,
  });
});
