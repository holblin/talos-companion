import { Provider } from "@react-spectrum/s2/Provider";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import RecoveryPlan from "../../../client/setup/RecoveryPlan";

function mount(version = "0.3.17", destination = "drive") {
  render(
    <Provider>
      <p>sensitive-fixture sibling</p>
      <RecoveryPlan
        issuer="https://owner:sensitive-fixture@companion.example.test:8443/sensitive-fixture?signature=sensitive-fixture#sensitive-fixture"
        version={version}
        destination={destination}
      />
    </Provider>,
  );
}

it("prints only the standalone plan, including the independent recovery drill", async () => {
  const page = {
    document: document.implementation.createHTMLDocument(),
    print: vi.fn(),
  };
  vi.spyOn(window, "open").mockReturnValue(page as unknown as Window);
  mount();
  await userEvent.click(
    screen.getByRole("button", { name: "Print recovery checklist" }),
  );
  expect(page.print).toHaveBeenCalledOnce();
  const text = page.document.body.textContent;
  expect(text).not.toContain("sensitive-fixture");
  for (const field of [
    "Companion 0.3.17",
    "https://companion.example.test:8443",
    "Google Drive",
    "physical host",
    "DNS",
    "Git credentials",
    "Original archive passphrase",
    "Separate Omni database",
    "Omni encryption key",
    "Isolate",
    "kubectl get nodes",
    "Elapsed time",
    "newest recovered snapshot",
    "Every undocumented dependency",
  ])
    expect(text).toContain(field);
});

it("offers an offline text file when popups are blocked and omits opaque inputs", async () => {
  vi.spyOn(window, "open").mockReturnValue(null);
  const create = vi
    .fn<(blob: Blob) => string>()
    .mockReturnValue("blob:checklist");
  vi.stubGlobal(
    "URL",
    class extends URL {
      static override createObjectURL = create;
      static override revokeObjectURL = vi.fn();
    },
  );
  const click = vi
    .spyOn(HTMLAnchorElement.prototype, "click")
    .mockImplementation(() => {});
  mount(
    "sensitive-fixture",
    "https://files.example.test/?token=sensitive-fixture",
  );
  await userEvent.click(
    screen.getByRole("button", { name: "Print recovery checklist" }),
  );
  expect(screen.getByRole("alert").textContent).toContain("text editor");
  await userEvent.click(
    screen.getByRole("button", { name: /Download checklist/ }),
  );
  expect(click.mock.instances[0]).toHaveProperty(
    "download",
    "companion-recovery-checklist.txt",
  );
  const file = create.mock.calls[0]?.[0];
  expect(file?.type).toContain("text/plain");
  if (!file) throw new Error("Missing checklist");
  const text = await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      resolve(reader.result);
    };
    reader.onerror = () => {
      reject(reader.error ?? new Error("Read failed"));
    };
    reader.readAsText(file);
  });
  expect(text).toContain("Drill record");
  expect(text).not.toContain("sensitive-fixture");
});
