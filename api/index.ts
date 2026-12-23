import app from "../server/app";
import { startWatcher } from "../server/reconcile";

const globalState = globalThis as unknown as { invoiceSyncWatcher?: boolean };
if (!globalState.invoiceSyncWatcher) {
  globalState.invoiceSyncWatcher = true;
  startWatcher();
}

export default {
  fetch: (request: Request) => app.fetch(request),
};

export const GET = (request: Request) => app.fetch(request);
export const POST = (request: Request) => app.fetch(request);
export const OPTIONS = (request: Request) => app.fetch(request);
