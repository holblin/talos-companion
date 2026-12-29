import BackupPlan from "../../../client/backups/BackupPlan";
import OmniSnapshots from "../../../client/backups/OmniSnapshots";
import Secret from "../../../client/components/Secret";
import { OmniConfiguration } from "../../../client/access/AccessPages";
import { reviewStep } from "../../../client/access/OmniProgress";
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
      issuer: "https://companion.test",
      api_origin: "https://lan.test:8443",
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
function mount(element: React.ReactNode, data: unknown = report) {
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

it("opens Omni storage without credentials in the link or an Admin key", async () => {
  const data = structuredClone(report);
  if (!data.evidence.review) throw new Error("Missing review");
  data.evidence.review.login = 700;
  const user = userEvent.setup();
  const fetchMock = mount(
    <OmniConfiguration
      backupKeys={<Secret label="Secret Access Key" value="sample-secret" />}
    />,
    data,
  );
  const link = await screen.findByRole("link", {
    name: /Open Backup Storage in Omni/,
  });
  expect(link.getAttribute("href")).toBe(
    "https://omni.invalid/settings/backups",
  );
  expect(
    screen.queryByLabelText("Temporary Omni service account key"),
  ).toBeNull();
  expect(document.body.textContent).not.toContain("sample-secret");
  screen.getByText("https://companion.test");
  screen.getByText("us-east-1");
  await user.click(
    screen.getByRole("button", { name: "Copy Secret Access Key" }),
  );
  expect(await navigator.clipboard.readText()).toBe("sample-secret");
  expect(fetchMock.mock.calls.some(([, init]) => init?.method === "POST")).toBe(
    false,
  );
});

it("requires explicit consent and a masked key for the reviewed API target", async () => {
  const data = structuredClone(report);
  if (!data.evidence.review) throw new Error("Missing review");
  data.evidence.review.login = 700;
  const user = userEvent.setup();
  const fetchMock = mount(<OmniMilestones />, data);
  await user.click(
    await screen.findByRole("button", {
      name: /Advanced .*Apply with an Omni service account/,
    }),
  );
  const input = await screen.findByLabelText(
    "Temporary Omni service account key",
  );
  expect(input.getAttribute("type")).toBe("password");
  const button = screen.getByRole("button", { name: "Apply backup settings" });
  await user.type(input, "fake-key");
  expect(button.hasAttribute("disabled")).toBe(true);
  await user.click(
    screen.getByRole("checkbox", { name: /I verified the Omni API/ }),
  );
  await user.click(button);
  await screen.findByText(/Omni accepted the S3 settings/);
  const calls = fetchMock.mock.calls.filter(
    ([path]) => path === "/api/omni/backup",
  );
  expect(calls).toHaveLength(1);
  const body = calls[0]?.[1]?.body;
  if (typeof body !== "string") throw new Error("Expected JSON");
  expect(JSON.parse(body)).toEqual({
    id: "rev",
    target: "https://lan.test:8443",
    issuer: "https://companion.test",
    confirmed: true,
    key: "fake-key",
  });
  expect(screen.queryByDisplayValue("fake-key")).toBeNull();
});

it("resumes the saved stage and only completes for the expected signed snapshot", async () => {
  const data = structuredClone(report);
  const review = data.evidence.review;
  if (!review) throw new Error("Missing review");
  mount(<OmniConfiguration />, data);
  await screen.findByText("Step 4 of 6 · Restart");
  expect(
    screen
      .getByRole("list", { name: "Omni setup progress" })
      .querySelector('[aria-current="step"]')?.textContent,
  ).toContain("Restart");
  const loggedIn = { ...review, login: 1234 };
  expect(reviewStep(loggedIn)).toBe(4);
  const approved = { ...loggedIn, backup_applied: 2345 };
  expect(reviewStep(approved)).toBe(5);
  const received = { ...approved, uploads: { [cluster]: 3456 } };
  expect(reviewStep(received)).toBe(6);
  expect(reviewStep({ ...received, reachable: false })).toBe(3);
  expect(reviewStep({ ...received, mode: "new" })).toBe(4);
});

it("separates received snapshots from confirmed archive copies", async () => {
  const data = structuredClone(report);
  data.evidence.names = { [cluster]: "lab" };
  data.inventory = ["one", "two"].map((name, i) => ({
    cluster,
    name: name + ".snapshot",
    time: 100 - i,
    bytes: 8198404,
    copies: i ? ["mounted"] : [],
  }));
  mount(<OmniSnapshots backups={[]} />, data);
  expect(await screen.findAllByText("8.20 MB")).toHaveLength(2);
  const events = userEvent.setup();
  for (const title of screen.getAllByText("Omni snapshot · lab"))
    await events.click(title);
  expect(screen.getAllByRole("button", { name: "Edit name" })).toHaveLength(2);
  screen.getByText("/data/receiver/omni/" + cluster + "/one.snapshot");
  screen.getByText("No confirmed archive copy");
  screen.getByText(/Included in Mounted directory/);
});

it("requires explicit downtime consent and a key before enabling coordinated capture", async () => {
  const events = userEvent.setup();
  const fetchMock = mount(
    <BackupPlan destination="drive" enabled interval={86400} />,
    {
      target: "https://omni.test",
      host_available: true,
      host: false,
      clusters: false,
      needs_key: false,
      status: null,
    },
  );
  await events.click(
    await screen.findByRole("button", { name: "Choose what to back up" }),
  );
  await events.click(
    screen.getByRole("checkbox", { name: /Request fresh etcd/ }),
  );
  await events.click(
    screen.getByRole("checkbox", { name: /Capture Omni database/ }),
  );
  const save = screen.getByRole("button", { name: "Save backup plan" });
  await events.click(save);
  expect(
    fetchMock.mock.calls.filter(([, init]) => init?.method === "POST"),
  ).toHaveLength(0);
  await events.type(
    screen.getByLabelText("Omni backup service account key"),
    "test-key",
  );
  await events.click(save);
  expect(
    fetchMock.mock.calls.filter(([, init]) => init?.method === "POST"),
  ).toHaveLength(0);
  await events.click(
    screen.getByRole("checkbox", { name: /Allow the host helper/ }),
  );
  await events.click(save);
  await waitFor(() => {
    expect(
      fetchMock.mock.calls.filter(([, init]) => init?.method === "POST"),
    ).toHaveLength(1);
  });
  expect(
    fetchMock.mock.calls.find(([, init]) => init?.method === "POST")?.[1]?.body,
  ).toContain('"downtime_approved":true');
  expect(screen.queryByLabelText("Omni backup service account key")).toBeNull();
});
