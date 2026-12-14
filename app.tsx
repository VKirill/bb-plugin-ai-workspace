import {
  definePluginApp,
  experimental_InfoSection as InfoSection,
  type ExperimentalThreadContextCardProps,
} from "@get-bb/plugin-sdk/app";
import { WorkspacePage } from "./src/modules/machines/ui/workspace-page";
import { Access } from "./src/modules/agent-context/ui/access";
import "./app.css";

function WorkspaceContextCard({ threadId, environment }: ExperimentalThreadContextCardProps) {
  return (
    <InfoSection label="AI Workspace">
      <div className="px-2 pb-2">
        <Access key={threadId + ":" + (environment?.id ?? "any")} threadId={threadId} />
      </div>
    </InfoSection>
  );
}

export default definePluginApp(app => {
  app.slots.experimental_threadContextItem({
    id: "workspace-access",
    title: "AI Workspace",
    group: "9_ai-workspace",
    order: 20,
    card: { section: WorkspaceContextCard },
  });
  app.slots.experimental_threadInfoSection({
    id: "workspace-access-info",
    group: "9_ai-workspace",
    order: 20,
    component: WorkspaceContextCard,
  });
  app.slots.navPanel({
    id: "workspace", path: "workspace", title: "AI Workspace",
    icon: "Boxes", component: WorkspacePage,
  });
});
