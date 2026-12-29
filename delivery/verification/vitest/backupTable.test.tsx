import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Provider } from "@react-spectrum/s2/Provider";
import { expect, it } from "vitest";
import BackupTable from "../../../client/backups/BackupTable";

it("interleaves snapshots and downloads by time with undated imports last", async () => {
  const events = userEvent.setup();
  const backups = [
    "old file.tcb",
    "companion-1794078000-abcd1234.tcb",
    "companion-1794078002-abcd1234.tcb",
  ].map((name) => ({ name, bytes: 7000000 }));
  render(
    <Provider>
      <BackupTable
        backups={backups}
        snapshots={[
          {
            cluster: "uuid",
            name: "one.snapshot",
            time: 1794078001,
            bytes: 123,
            copies: [],
          },
        ]}
        names={{ uuid: "lab" }}
        snapshotDetails={() => "Snapshot details"}
      />
    </Provider>,
  );
  const rows = screen.getAllByRole("listitem");
  expect(rows.map((row) => row.querySelector("time")?.dateTime)).toEqual([
    ...[1794078002, 1794078001, 1794078000].map((time) =>
      new Date(time * 1000).toISOString(),
    ),
    undefined,
  ]);
  expect(rows[1]?.textContent).toContain("Omni snapshot · lab");
  expect(rows[1]?.querySelector("a")).toBeNull();
  expect(rows[3]?.textContent).toContain("Creation date unavailable");
  const link = screen.getByRole("link", { name: "Download old file.tcb" });
  expect(link.getAttribute("href")).toBe("/api/backups/old%20file.tcb");
  expect(link.hasAttribute("download")).toBe(true);
  expect(screen.getAllByText("7.00 MB")).toHaveLength(3);
  const button = screen.getByRole("button", {
    name: /Creation date unavailable/,
  });
  await events.click(button);
  expect(button.getAttribute("aria-expanded")).toBe("true");
  expect(screen.getByText("/data/backups/old file.tcb")).toBeTruthy();
});
