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
