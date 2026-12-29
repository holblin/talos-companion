import { Provider } from "@react-spectrum/s2/Provider";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import OmniHostApply from "../../../client/access/OmniHostApply";
import { api } from "../../../client/shell/api";

vi.mock("../../../client/shell/api", () => ({ api: vi.fn() }));
const request = {
  integration: {
    profile: "lan" as const,
    companion_url: "https://companion.test",
    omni_url: "https://omni.test",
    s3_endpoint: "https://companion.test",
  },
  primary_config: "private-yaml",
  revision: "review",
  migrate_address: false,
};
const success = {
  available: true,
  status: { running: false, success: true, phase: "done", at: 12 },
};
function setup(migrate = false) {
  vi.mocked(api).mockReset();
  const onApplied = vi.fn();
  const onDownload = vi.fn();
  const user = userEvent.setup();
  function show() {
    render(
      <Provider>
        <OmniHostApply
          request={{ ...request, migrate_address: migrate }}
          disabled={false}
          onDownload={onDownload}
          onApplied={onApplied}
        />
      </Provider>,
    );
  }
  return { user, onApplied, onDownload, show };
}
const trigger = () => screen.findByRole("button", { name: /Apply on host/ });
const confirm = () =>
  screen.findByRole("button", { name: "Apply and restart Omni" });

it.each([true, false])(
  "keeps manual download when host apply is unavailable (migration %s)",
  async (migrate) => {
    const { user, onDownload, show } = setup(migrate);
    vi.mocked(api).mockResolvedValue({ available: false, status: null });
    show();
    await user.click(screen.getByRole("button", { name: /Download reviewed/ }));
    expect(onDownload).toHaveBeenCalledOnce();
    expect(screen.queryByRole("button", { name: /Apply on host/ })).toBeNull();
    expect(api).toHaveBeenCalledTimes(migrate ? 0 : 1);
  },
);

it("never advances on a saved success or a repeated stale result", async () => {
  const { user, onApplied, show } = setup();
  vi.mocked(api)
    .mockResolvedValueOnce(success)
    .mockResolvedValueOnce({ started: true })
    .mockResolvedValue(success);
  show();
  await screen.findByText(/Last host apply succeeded/);
  expect(onApplied).not.toHaveBeenCalled();
  await user.click(await trigger());
  await user.click(await confirm());
  await screen.findByText(/Could not confirm this restart/);
  expect(onApplied).not.toHaveBeenCalled();
});

it("requires explicit confirmation and waits for a successful host check", async () => {
  const { user, onApplied, show } = setup();
  vi.mocked(api)
    .mockResolvedValueOnce({ available: true, status: null })
    .mockResolvedValueOnce({ started: true })
    .mockResolvedValueOnce({
      available: true,
      status: { running: true, phase: "restart" },
    })
    .mockResolvedValue(success);
  show();
  await user.click(await trigger());
  await user.click(await screen.findByRole("button", { name: "Cancel" }));
  expect(api).toHaveBeenCalledTimes(1);
  await user.click(await trigger());
  await user.click(await confirm());
  await screen.findByText(/checking Omni API health/);
  expect(api).toHaveBeenNthCalledWith(2, "/api/omni/host", {
    confirmed: true,
    request,
  });
  expect(onApplied).not.toHaveBeenCalled();
  await waitFor(
    () => {
      expect(onApplied).toHaveBeenCalledOnce();
    },
    {
      timeout: 3500,
    },
  );
});

it("warns about rollback without rendering helper details", async () => {
  const { user, onApplied, show } = setup();
  vi.mocked(api)
    .mockResolvedValueOnce({ available: true, status: null })
    .mockResolvedValueOnce({ started: true })
    .mockResolvedValue({
      available: true,
      status: {
        running: false,
        success: false,
        error: "private-yaml",
        phase: "private-yaml",
      },
    });
  show();
  await user.click(await trigger());
  await user.click(await confirm());
  await screen.findByText(/Last host apply failed/);
  expect(screen.queryByText(/private-yaml/)).toBeNull();
  expect(onApplied).not.toHaveBeenCalled();
});

it("resumes polling a running host after reload without advancing", async () => {
  const { onApplied, show } = setup();
  vi.mocked(api)
    .mockResolvedValueOnce({
      available: true,
      status: { running: true, phase: "restart" },
    })
    .mockResolvedValue(success);
  show();
  await screen.findByText(/checking Omni API health/);
  expect((await trigger()).hasAttribute("disabled")).toBe(true);
  await screen.findByText(/Last host apply succeeded/, {}, { timeout: 3500 });
  expect(onApplied).not.toHaveBeenCalled();
  expect(api).toHaveBeenCalledTimes(2);
});
