import { register } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { MessageChannel } from "node:worker_threads";

const here = dirname(fileURLToPath(import.meta.url));
const { port1, port2 } = new MessageChannel();

function request(cmd) {
  return new Promise((resolve, reject) => {
    const onMessage = (msg) => {
      if (msg && msg.cmd === cmd && msg.ok === true) {
        port1.off("message", onMessage);
        resolve();
        return;
      }
      if (msg && msg.ok === false) {
        port1.off("message", onMessage);
        reject(new Error(msg.error ?? "stub control failed"));
      }
    };
    port1.on("message", onMessage);
    port1.postMessage(cmd);
  });
}

globalThis.__featureStubControl = {
  enable: () => request("enable"),
  disable: () => request("disable"),
};

register(pathToFileURL(join(here, "feature-resolve.mjs")).href, {
  data: { port: port2 },
  transferList: [port2],
});
