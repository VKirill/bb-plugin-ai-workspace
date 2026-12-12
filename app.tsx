import { definePluginApp } from "@get-bb/plugin-sdk/app";
import { WorkspacePage } from "./src/modules/engine/ui/workspace-page";
import "./app.css";

export default definePluginApp(app => {
  app.slots.navPanel({
    id: "workspace", path: "workspace", title: "AI Workspace",
    icon: "Boxes", component: WorkspacePage,
  });
});
