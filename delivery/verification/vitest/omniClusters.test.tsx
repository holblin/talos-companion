import { Provider } from "@react-spectrum/s2/Provider";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import OmniClusters from "../../../client/access/OmniClusters";
import { api } from "../../../client/shell/api";

vi.mock("../../../client/shell/api", () => ({ api: vi.fn() }));

it("shows independent update states and refreshes the cluster list", async () => {
  vi.mocked(api)
    .mockResolvedValueOnce({
      configured: true,
      endpoint: "https://omni.example",
      clusters: [
        {
          name: "homelab",
          talos: { version: "1.9.8", state: "available", update: "1.10.1" },
          kubernetes: { version: "1.32.1", state: "current" },
        },
      ],
    })
    .mockResolvedValueOnce({
      configured: true,
      endpoint: "https://omni.example",
      clusters: [],
    });
  render(
    <Provider>
      <QueryClientProvider client={new QueryClient()}>
        <OmniClusters userId="owner" />
      </QueryClientProvider>
    </Provider>,
  );
  expect(await screen.findByText("homelab")).toBeTruthy();
  expect(screen.getByText("1.9.8")).toBeTruthy();
  expect(screen.getByText("1.32.1")).toBeTruthy();
  expect(screen.getByText("Update available · 1.10.1")).toBeTruthy();
  expect(screen.getByText("Up to date")).toBeTruthy();
  await userEvent.click(
    screen.getByRole("button", { name: "Refresh clusters" }),
  );
  expect(await screen.findByText(/No clusters visible/)).toBeTruthy();
  expect(screen.queryByText("homelab")).toBeNull();
});

it("connects a masked Reader key to the saved origin and forgets the local copy", async () => {
  const endpoint = "https://omni.example";
  const empty = { configured: false, endpoint, saved: false };
  vi.mocked(api)
    .mockReset()
    .mockResolvedValueOnce(empty)
    .mockResolvedValueOnce({ ok: true })
    .mockResolvedValueOnce({
      configured: true,
      endpoint,
      saved: true,
      clusters: [],
    })
    .mockResolvedValueOnce({ ok: true })
    .mockResolvedValueOnce(empty);
  render(
    <Provider>
      <QueryClientProvider client={new QueryClient()}>
        <OmniClusters userId="owner" />
      </QueryClientProvider>
    </Provider>,
  );
  const input = await screen.findByLabelText("Omni Reader key");
  expect(input.getAttribute("type")).toBe("password");
  await userEvent.type(input, "example");
  await userEvent.click(screen.getByRole("button", { name: "Connect Reader" }));
  const remove = await screen.findByRole("button", {
    name: "Forget Reader key",
  });
  expect(api).toHaveBeenCalledWith("/api/omni/clusters", {
    endpoint,
    key: "example",
  });
  expect(screen.queryByDisplayValue("example")).toBeNull();
  await userEvent.click(remove);
  expect(await screen.findByLabelText("Omni Reader key")).toBeTruthy();
  expect(api).toHaveBeenCalledWith("/api/omni/clusters", {
    endpoint: "",
    key: "",
  });
});

it("only enables automatic Admin renewal after explicit selection", async () => {
  const endpoint = "https://omni.example";
  vi.mocked(api)
    .mockReset()
    .mockResolvedValueOnce({ configured: false, saved: false, endpoint })
    .mockResolvedValueOnce({ ok: true })
    .mockResolvedValueOnce({
      configured: true,
      endpoint,
      expires: 2100000000,
      saved: true,
      clusters: [],
    });
  render(
    <Provider>
      <QueryClientProvider client={new QueryClient()}>
        <OmniClusters userId="owner" />
      </QueryClientProvider>
    </Provider>,
  );
  await userEvent.click(
    await screen.findByRole("checkbox", { name: /auto-renewing Admin/ }),
  );
  await userEvent.type(screen.getByLabelText("Omni Admin key"), "example");
  await userEvent.click(
    screen.getByRole("button", { name: "Connect automation" }),
  );
  expect(await screen.findByText(/Automatic renewal starts/)).toBeTruthy();
  expect(api).toHaveBeenCalledWith("/api/omni/clusters", {
    endpoint,
    key: "example",
    automation: true,
  });
});
