import { experimental_defineHostEntry } from "@get-bb/plugin-sdk/host";
import { hostContract } from "../host-contract";
import { agentContext, hostCatalog } from "../../agent-context/services/context";
import { workspace } from "../../workspace/services/manage";
import { manage } from "../../engine/services/manage";

let writing = false;

export const worker = experimental_defineHostEntry({
  contract: hostContract,
  handlers: {
    async context(query, { signal, experimental_paths: paths }) {
      if (writing) throw new Error("Машина занята.");
      return agentContext(paths.dataDir, query, signal);
    },
    async catalog(query, { signal, experimental_paths: paths }) {
      if (writing) throw new Error("Машина занята.");
      return hostCatalog(paths.dataDir, query, signal);
    },
    async workspace({ source, action }, { signal, experimental_paths: paths }) {
      if (writing) throw new Error("Дождитесь завершения операции на машине.");
      writing = true;
      try {
        return await workspace(paths.dataDir, source, action, signal);
      } finally { writing = false; }
    },
    async engine({ action }, { signal, experimental_paths: paths }) {
      const writes = action === "install" || action === "rollback";
      if (writes && writing) throw new Error("На машине уже идёт установка или переключение версии.");
      if (writes) writing = true;
      try {
        return await manage(action, paths.dataDir, paths.tempDir, signal);
      } finally {
        if (writes) writing = false;
      }
    },
  },
});
