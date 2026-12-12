import { experimental_defineHostEntry } from "@get-bb/plugin-sdk/host";
import { hostContract } from "../contract";
import { manage } from "../services/manage";

let writing = false;

export const worker = experimental_defineHostEntry({
  contract: hostContract,
  handlers: {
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
