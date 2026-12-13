import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Provider } from "@react-spectrum/s2/Provider";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, expect, it, vi } from "vitest";
import RecoveryEvidence, {
  type Report,
} from "../../../client/backups/RecoveryEvidence";
import OmniMilestones from "../../../client/access/OmniMilestones";

const cluster = "12345678-1234-4123-8123-123456789012";
const report: Report = {
  now: 100000,
  local_present: true,
  snapshots: { [cluster]: 100, other: 99999 },
  evidence: {
    received: { [cluster]: 99900 },
    max_age_hours: 2,
    outcomes: {
      mounted: {
        attempted_at: 99990,
        completed_at: 99950,
        scheduled: true,
        warning: "Remote transfer failed",
        completed: {
          name: "companion-previous.tcb",
          at: 99940,
          snapshots: { [cluster]: 100 },
          read_at: null,
        },
      },
    },
    review: {
      id: "rev",
      origin: "https://omni.invalid",
      mode: "existing",
      generated_at: 500,
      checked_at: 600,
      reachable: true,
      expected: cluster,
      login: null,
      rehearsal: null,
      retrieved: null,
      uploads: { other: 800 },
    },
  },
};
function mount(element: React.ReactNode, data = report) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const fetchMock = vi.fn((_url: string, init?: RequestInit) =>
    Promise.resolve(
      Response.json(init?.method === "POST" ? { ok: true } : data),
    ),
  );
  vi.stubGlobal("fetch", fetchMock);
  render(
    <Provider>
      <QueryClientProvider client={client}>{element}</QueryClientProvider>
    </Provider>,
  );
  return fetchMock;
}
afterEach(() => vi.unstubAllGlobals());
it("warns on Overview when a recorded local archive disappears", async () => {
  const data = structuredClone(report);
  data.local_present = false;
  const local = data.evidence.outcomes["mounted"];
  if (!local) throw new Error("Missing copy fixture");
  local.warning = null;
  data.evidence.outcomes = { local };
  mount(<RecoveryEvidence summary destination="local" />, data);
  expect((await screen.findByRole("alert")).textContent).toContain(
    "missing from local storage",
  );
});
it("reports an old snapshot even when the latest archive and signed receipt are recent", async () => {
  mount(<RecoveryEvidence destination="mounted" />);
  expect((await screen.findByRole("alert")).textContent).toContain(
    "Scheduled attempt",
  );
  expect(screen.getByText(/Remote transfer failed/)).toBeTruthy();
  expect(screen.getByText(/Stale · Latest snapshot/)).toBeTruthy();
  expect(screen.getByText(/Mounted directory · Stale/)).toBeTruthy();
  expect(screen.getByText(/companion-previous\.tcb$/)).toBeTruthy();
  expect(screen.getByText("No matching readback recorded")).toBeTruthy();
});
it("keeps the expected cluster pending after a successful probe and an unrelated upload", async () => {
  const user = userEvent.setup();
  const fetchMock = mount(<OmniMilestones />);
  expect(await screen.findByText(/Waiting for a signed snapshot/)).toBeTruthy();
  expect(screen.getByText(/Reachable from Companion/)).toBeTruthy();
  await user.click(screen.getByRole("checkbox", { name: /signed in to Omni/ }));
  await waitFor(() => {
    expect(
      fetchMock.mock.calls.some(
        ([, init]) =>
          init?.body ===
          JSON.stringify({
            action: "confirm",
            step: "login",
            done: true,
            id: "rev",
          }),
      ),
    ).toBe(true);
  });
  expect(screen.getByText(/Waiting for a signed snapshot/)).toBeTruthy();
});
