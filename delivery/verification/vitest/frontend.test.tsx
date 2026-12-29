import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { User as AriaUser } from "@react-aria/test-utils";
import { QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, RouterProvider } from "@tanstack/react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createAppRouter } from "../../../client/shell/router";
import { queryClient } from "../../../client/shell/query";

const user = {
  id: "test-admin",
  name: "Test Admin",
  email: "admin@example.test",
  admin: true,
};
const settings = {
  retention: { recovery_keep_last: 7, snapshot_keep_last: 30 },
  schedule: { enabled: true, interval_seconds: 86400, destination: "local" },
};
const overview = {
  settings,
  issuer: "https://companion.example.test",
  client_id: "omni",
  client_secret: "test-only-secret",
  redirect_uri: "https://omni.example.test/callback",
  s3_access_key: "test-key",
  s3_secret_key: "test-only-key",
  bucket: "omni",
  mounted: null,
  drive: { client_id: "", folder_id: "", connected: false },
  retention: settings.retention,
  streaming_backups: true,
};
const backups = [{ name: "test-recovery.tcb", bytes: 1024 }];
let initialized = false;
let authenticated = false;
let signInUrls: string[] = [];
let keepSession = true;
let requests: { path: string; body: unknown }[] = [];
let router = createAppRouter(createMemoryHistory({ initialEntries: ["/"] }));

beforeEach(() => {
  router = createAppRouter(createMemoryHistory({ initialEntries: ["/"] }));
  queryClient.clear();
  initialized = false;
  authenticated = false;
  signInUrls = [];
  keepSession = true;
  requests = [];
  vi.stubGlobal(
    "fetch",
    vi.fn((input: string, init?: RequestInit) => {
      const path = input;
      const body: unknown =
        typeof init?.body === "string" ? JSON.parse(init.body) : init?.body;
      requests.push({ path, body });
      let value: unknown;
      let status = 200;
      if (path === "/api/status")
        value = {
          initialized,
          version: "0.3.16-server",
          https_required: signInUrls.length > 0,
          sign_in_urls: signInUrls,
        };
      else if (path === "/api/me") {
        value = authenticated ? user : { error: "Sign in required" };
        status = authenticated ? 200 : 401;
      } else if (path === "/api/login") {
        authenticated = keepSession;
        value = user;
      } else if (path === "/api/logout") {
        authenticated = false;
        value = {};
      } else if (path === "/api/overview") value = overview;
      else if (path === "/api/users") value = [user];
      else if (path === "/api/vault") value = [];
      else if (path === "/api/backups")
        value =
          init?.method === "POST"
            ? { name: "new-test-recovery.tcb", warning: null }
            : backups;
      else if (path === "/api/setup/check")
        value = {
          backup_passphrase: "test recovery passphrase",
          public_url: window.location.origin,
          mounted: null,
          settings,
        };
      else if (path === "/api/setup" || path === "/api/restore") {
        initialized = true;
        value = {};
      } else if (path === "/api/backup-run") value = { started: true };
      else if (path === "/api/backup-plan")
        value = {
          host: false,
          clusters: false,
          host_available: false,
          needs_key: false,
          target: "",
          status: requests.some((r) => r.path === "/api/backup-run")
            ? {
                phase: "Backup complete",
                running: false,
                name: "new-test-recovery.tcb",
              }
            : null,
        };
      else if (path === "/api/recovery/evidence")
        value = {
          now: 100,
          local_present: false,
          snapshots: {},
          evidence: {
            received: {},
            outcomes: {},
            max_age_hours: 48,
            review: null,
          },
        };
      else if (path === "/api/companion/access")
        value = { accesses: [], active_issuer: overview.issuer };
      else if (path === "/api/omni/connection")
        value = { providers: ["tailscale", "cloudflare"] };
      else if (path === "/api/settings") value = {};
      else {
        status = 404;
        value = { error: `Unexpected test request: ${path}` };
      }
      return Promise.resolve(
        new Response(JSON.stringify(value), {
          status,
          headers: { "content-type": "application/json" },
        }),
      );
    }),
  );
});

function accountMenuButton() {
  const button = screen.getAllByRole("button", { name: "Account menu" })[0];
  if (!button) throw new Error("Account menu is missing");
  return button;
}

function mount() {
  return render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
}

describe("Spectrum frontend workflows", () => {
  it("offers HTTPS routes without forwarding query data or showing credentials", async () => {
    initialized = true;
    signInUrls = [
      "https://main.example.test",
      "https://lan.example.test:8443",
      "http://example.test",
      "https://user@example.test",
    ];
    router = createAppRouter(
      createMemoryHistory({
        initialEntries: ["/omni-configuration?next=discard#private"],
      }),
    );
    mount();
    await screen.findByRole("heading", { name: "Open Companion over HTTPS" });
    expect(screen.queryByLabelText(/^Password/)).toBeNull();
    expect(screen.queryByText(/Forgot the administrator password/)).toBeNull();
    expect(
      screen.getAllByRole("link").map((l) => l.getAttribute("href")),
    ).toEqual([
      "https://main.example.test/omni-configuration",
      "https://lan.example.test:8443/omni-configuration",
    ]);
    expect(requests.some((r) => r.path === "/api/login")).toBe(false);
  });
  it("keeps the dashboard closed when the session cookie was rejected", async () => {
    initialized = true;
    keepSession = false;
    const events = userEvent.setup();
    mount();
    await events.type(
      await screen.findByLabelText(/Email address/),
      user.email,
    );
    await events.type(screen.getByLabelText(/^Password/), "test-only-password");
    await events.click(screen.getByRole("button", { name: "Sign in →" }));
    await screen.findByText(/browser didn’t keep the session/);
    await events.click(screen.getByRole("button", { name: "Dismiss" }));
    await waitFor(() => {
      expect(screen.queryByText(/browser didn’t keep the session/)).toBeNull();
    });
    expect(
      requests.some(
        (r) => r.path === "/api/overview" || r.path === "/api/backups",
      ),
    ).toBe(false);
  });
  it.each([
    [false, false],
    [true, false],
    [true, true],
  ])(
    "shows the backend version with initialized=%s and authenticated=%s",
    async (isInitialized, isAuthenticated) => {
      initialized = isInitialized;
      authenticated = isAuthenticated;
      mount();
      expect(await screen.findByText("Version 0.3.16-server")).toBeTruthy();
    },
  );

  it("sorts every account data column and keeps actions resize-only", async () => {
    initialized = true;
    authenticated = true;
    const accounts = [
      {
        ...user,
        id: "alpha",
        name: "alpha",
        email: "z@example.test",
        admin: false,
        created_by: "zoe",
        created_at: 100,
        last_login_at: 300,
      },
      {
        ...user,
        id: "beta",
        name: "Beta",
        email: "a@example.test",
        created_by: "amy",
        created_at: 200,
        last_login_at: 100,
      },
      {
        ...user,
        id: "legacy",
        name: "legacy",
        email: "m@example.test",
        created_by: null,
        created_at: null,
        last_login_at: null,
      },
    ];
    const fallback = globalThis.fetch;
    vi.stubGlobal(
      "fetch",
      vi.fn((input: string, init?: RequestInit) =>
        input === "/api/users"
          ? Promise.resolve(new Response(JSON.stringify(accounts)))
          : fallback(input, init),
      ),
    );
    router = createAppRouter(
      createMemoryHistory({ initialEntries: ["/accounts"] }),
    );
    mount();
    const grid = await screen.findByRole("grid", {
      name: "Workspace accounts",
    });
    await within(grid).findByText("Beta");
    const table = new AriaUser({ interactionType: "mouse" }).createTester(
      "Table",
      { root: grid },
    );
    const names = () =>
      table.getRowHeaders().map((header) => header.textContent);
    expect(names()).toEqual(["alpha", "Beta", "legacy"]);
    const expectations = [
      {
        column: "Account",
        ascending: ["alpha", "Beta", "legacy"],
        descending: ["legacy", "Beta", "alpha"],
      },
      {
        column: "Email",
        ascending: ["Beta", "legacy", "alpha"],
        descending: ["alpha", "legacy", "Beta"],
      },
      {
        column: "Role",
        ascending: ["Beta", "legacy", "alpha"],
        descending: ["alpha", "Beta", "legacy"],
      },
      {
        column: "Created by",
        ascending: ["Beta", "alpha", "legacy"],
        descending: ["alpha", "Beta", "legacy"],
      },
      {
        column: "Created at",
        ascending: ["alpha", "Beta", "legacy"],
        descending: ["Beta", "alpha", "legacy"],
      },
      {
        column: "Last login at",
        ascending: ["Beta", "alpha", "legacy"],
        descending: ["alpha", "Beta", "legacy"],
      },
    ];
    for (const expectation of expectations) {
      await table.triggerColumnHeaderAction({
        column: expectation.column,
        action: 0,
      });
      expect(names()).toEqual(expectation.ascending);
      await table.triggerColumnHeaderAction({
        column: expectation.column,
        action: 1,
      });
      expect(names()).toEqual(expectation.descending);
    }
    await userEvent.click(
      within(grid).getByRole("button", { name: "Actions" }),
    );
    expect(screen.getByRole("menuitem", { name: /Resize/i })).toBeTruthy();
    expect(screen.queryByRole("menuitem", { name: /Sort/i })).toBeNull();
  });

  it("puts unified history before settings and destinations", async () => {
    initialized = true;
    authenticated = true;
    const events = userEvent.setup();
    mount();
    await events.click(await screen.findByRole("link", { name: "Backups" }));
    const table = await screen.findByRole("list", {
      name: "Backup history",
    });
    for (const name of ["Local storage", "Google Drive", "NFS / SMB"]) {
      expect(
        table.compareDocumentPosition(screen.getByRole("region", { name })) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
    }
    expect(within(table).getByRole("link", { name: /^Download/ })).toBeTruthy();
    expect(
      table.compareDocumentPosition(
        screen.getByRole("button", { name: "Backup settings" }),
      ) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });
  it("shows account history, creates accounts in a dialog, and opens password changes from the avatar", async () => {
    initialized = true;
    authenticated = true;
    const events = userEvent.setup();
    mount();
    await events.click(await screen.findByRole("link", { name: "Accounts" }));
    await screen.findByRole("grid", { name: "Workspace accounts" });
    expect(screen.getByRole("columnheader", { name: /^Email/ })).toBeTruthy();
    expect(screen.getByRole("gridcell", { name: user.email })).toBeTruthy();
    expect(
      screen.getByRole("columnheader", { name: /^Created by/ }),
    ).toBeTruthy();
    expect(
      screen.getByRole("columnheader", { name: /^Created at/ }),
    ).toBeTruthy();
    expect(
      screen.getByRole("columnheader", { name: /^Last login at/ }),
    ).toBeTruthy();
    await events.click(screen.getByRole("button", { name: "Add account" }));
    const dialog = await screen.findByRole("dialog");
    await events.type(
      within(dialog).getByLabelText(/Display name/),
      "New Member",
    );
    await events.type(
      within(dialog).getByLabelText(/Email address/),
      "member@example.test",
    );
    await events.type(
      within(dialog).getByLabelText(/^Password/),
      "test-only-password",
    );
    await events.click(
      within(dialog).getByRole("button", { name: "Create account" }),
    );
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).toBeNull();
    });
    expect(
      requests.some(
        (request) =>
          request.path === "/api/users" &&
          JSON.stringify(request.body) ===
            JSON.stringify({
              name: "New Member",
              email: "member@example.test",
              password: "test-only-password",
              admin: false,
            }),
      ),
    ).toBe(true);
    await events.click(accountMenuButton());
    const account = await screen.findByRole("dialog");
    expect(within(account).getByText(user.name)).toBeTruthy();
    expect(within(account).getByText(user.email)).toBeTruthy();
    await events.click(
      within(account).getByRole("button", { name: "Change password" }),
    );
    await screen.findByRole("heading", { name: "Change your password" });
    expect(router.state.location.pathname).toBe("/change-password");
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("keeps edit available for the current last administrator and saves profile changes", async () => {
    initialized = true;
    authenticated = true;
    const fallback = globalThis.fetch;
    vi.stubGlobal(
      "fetch",
      vi.fn((input: string, init?: RequestInit) => {
        if (input === "/api/users/" + user.id && init?.method === "PUT") {
          const body = JSON.parse(
            typeof init.body === "string" ? init.body : "{}",
          ) as {
            name: string;
            email: string;
            admin: boolean;
          };
          requests.push({ path: input, body });
          return Promise.resolve(
            new Response(JSON.stringify({ ...user, ...body })),
          );
        }
        return fallback(input, init);
      }),
    );
    const events = userEvent.setup();
    mount();
    await events.click(await screen.findByRole("link", { name: "Accounts" }));
    const accountTable = await screen.findByRole("grid", {
      name: "Workspace accounts",
    });
    expect(
      within(accountTable)
        .getAllByRole("columnheader")
        .map((header) => header.textContent),
    ).toEqual([
      "Account",
      "Actions",
      "Email",
      "Role",
      "Created by",
      "Created at",
      "Last login at",
    ]);
    const remove = await screen.findByRole<HTMLButtonElement>("button", {
      name: "Delete " + user.email,
    });
    expect(remove.disabled).toBe(true);
    expect(screen.queryByText("Last administrator")).toBeNull();
    await events.hover(
      screen.getByLabelText("Delete " + user.email + " unavailable"),
    );
    expect(await screen.findByRole("tooltip")).toHaveProperty(
      "textContent",
      "The last administrator cannot be deleted. Add another administrator first.",
    );
    await events.unhover(
      screen.getByLabelText("Delete " + user.email + " unavailable"),
    );
    await events.click(
      screen.getByRole("button", { name: "Edit " + user.email }),
    );
    const dialog = await screen.findByRole("dialog", { name: "Edit account" });
    expect(
      within(dialog).getByRole<HTMLInputElement>("checkbox", {
        name: "Administrator access",
      }).disabled,
    ).toBe(true);
    const name = within(dialog).getByLabelText(/Display name/);
    await events.clear(name);
    await events.type(name, "Updated Admin");
    await events.click(
      within(dialog).getByRole("button", { name: "Save changes" }),
    );
    await waitFor(() => {
      expect(screen.queryByRole("dialog", { name: "Edit account" })).toBeNull();
    });
    expect(
      requests.some(
        (request) =>
          request.path === "/api/users/" + user.id &&
          JSON.stringify(request.body) ===
            JSON.stringify({
              name: "Updated Admin",
              email: user.email,
              admin: true,
            }),
      ),
    ).toBe(true);
  });

  it("allows the current administrator to delete their account when another administrator remains", async () => {
    initialized = true;
    authenticated = true;
    const fallback = globalThis.fetch;
    vi.stubGlobal(
      "fetch",
      vi.fn((input: string, init?: RequestInit) => {
        if (input === "/api/users")
          return Promise.resolve(
            new Response(
              JSON.stringify([
                user,
                { ...user, id: "other-admin", email: "other@example.test" },
              ]),
            ),
          );
        if (input === "/api/users/" + user.id && init?.method === "DELETE") {
          requests.push({ path: input, body: undefined });
          return Promise.resolve(new Response(JSON.stringify({ ok: true })));
        }
        return fallback(input, init);
      }),
    );
    const events = userEvent.setup();
    mount();
    await events.click(await screen.findByRole("link", { name: "Accounts" }));
    const remove = await screen.findByRole<HTMLButtonElement>("button", {
      name: "Delete " + user.email,
    });
    expect(remove.disabled).toBe(false);
    await events.click(remove);
    const confirmation = await screen.findByRole("alertdialog");
    expect(confirmation.textContent).toContain("You will be signed out");
    await events.click(
      within(confirmation).getByRole("button", { name: "Delete" }),
    );
    await screen.findByRole("heading", { name: "Sign in to your companion" });
  });

  it("preserves recovery data when accounts fail and retries only the failed section", async () => {
    initialized = true;
    authenticated = true;
    let failed = true;
    const fetch = globalThis.fetch;
    vi.stubGlobal(
      "fetch",
      vi.fn((input: string, init?: RequestInit) => {
        if (input === "/api/users" && failed)
          return Promise.resolve(
            new Response(
              JSON.stringify({ error: "Accounts service unavailable" }),
              { status: 503 },
            ),
          );
        return fetch(input, init);
      }),
    );
    const events = userEvent.setup();
    mount();
    await screen.findByRole("button", { name: "Retry accounts" });
    await screen.findByText("1 encrypted");
    expect(screen.queryByText("0 encrypted")).toBeNull();
    expect(screen.queryByText("Needs setup")).toBeNull();
    expect(screen.queryByText("Your first backup starts here.")).toBeNull();
    expect(screen.getByText("Some data unavailable")).toBeTruthy();
    const backupRequests = requests.filter(
      (request) => request.path === "/api/backups",
    ).length;
    failed = false;
    await events.click(screen.getByRole("button", { name: "Retry accounts" }));
    await screen.findByText("1 account");
    expect(
      requests.filter((request) => request.path === "/api/backups"),
    ).toHaveLength(backupRequests);
  });

  it("does not present pending recovery files as empty", async () => {
    initialized = true;
    authenticated = true;
    const fetch = globalThis.fetch;
    let resolveBackups: ((value: Response) => void) | undefined;
    vi.stubGlobal(
      "fetch",
      vi.fn((input: string, init?: RequestInit) => {
        if (input === "/api/backups")
          return new Promise<Response>((resolve) => {
            resolveBackups = resolve;
          });
        return fetch(input, init);
      }),
    );
    mount();
    await screen.findByText("Loading recovery files…");
    expect(screen.queryByText("Your first backup starts here.")).toBeNull();
    expect(screen.queryByText("0 encrypted")).toBeNull();
    expect(screen.queryByText("No recovery file yet")).toBeNull();
    if (!resolveBackups) throw new Error("Recovery request was not started");
    resolveBackups(new Response(JSON.stringify(backups)));
    await screen.findByText("1 encrypted");
  });

  it("explains missing image connectors directly on access tiles", async () => {
    initialized = true;
    authenticated = true;
    const fallback = globalThis.fetch;
    vi.stubGlobal(
      "fetch",
      vi.fn((input: string, init?: RequestInit) => {
        if (input === "/api/omni/connection") {
          return Promise.resolve(
            new Response(JSON.stringify({ providers: [] })),
          );
        }
        return fallback(input, init);
      }),
    );
    router = createAppRouter(
      createMemoryHistory({ initialEntries: ["/access"] }),
    );
    mount();
    expect(
      await screen.findAllByText("holblin/talos-companion:latest"),
    ).toHaveLength(2);
    expect(screen.getAllByText("Not available in this image")).toHaveLength(2);
    expect(screen.queryByRole("button", { name: "Add Tailscale" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Add Cloudflare" })).toBeNull();
    expect(
      screen
        .getByRole("button", { name: "Add Local HTTPS" })
        .hasAttribute("disabled"),
    ).toBe(false);
  });

  it("focuses route headings and links directly to Google Drive setup", async () => {
    initialized = true;
    authenticated = true;
    const events = userEvent.setup();
    mount();
    await screen.findByRole("button", {
      name: "Connect Google Drive",
    });
    await events.click(screen.getByRole("link", { name: "Backups" }));
    expect(document.activeElement).toBe(
      screen.getByRole("heading", { name: "A way back, always." }),
    );
    await events.click(screen.getByRole("link", { name: "Overview" }));
    await events.click(
      screen.getByRole("button", { name: "Connect Google Drive" }),
    );
    await screen.findByRole("heading", { name: "Connect Google Drive" });
    expect(router.state.location.pathname).toBe("/backups");
    expect(router.state.location.hash).toBe("google-drive");
    expect(
      screen
        .getByRole("dialog", { name: "Google Drive setup" })
        .contains(document.activeElement),
    ).toBe(true);
  });

  it("shows recovery errors in a dismissible S2 toast and allows retry", async () => {
    initialized = true;
    const events = userEvent.setup();
    const fallback = globalThis.fetch;
    let failRecovery = true;
    vi.stubGlobal(
      "fetch",
      vi.fn((input: string, init?: RequestInit) => {
        if (input === "/api/password/recover") {
          return Promise.resolve(
            new Response(
              JSON.stringify(
                failRecovery
                  ? { error: "Invalid, expired or already used recovery code" }
                  : { ok: true },
              ),
              { status: failRecovery ? 401 : 200 },
            ),
          );
        }
        return fallback(input, init);
      }),
    );
    mount();
    await screen.findByRole("button", { name: "Sign in →" });
    await events.click(screen.getByText("Forgot the administrator password?"));
    expect(screen.queryByRole("button", { name: "Sign in →" })).toBeNull();
    expect(
      screen.getByRole("heading", { name: "Recover administrator access" }),
    ).toBe(document.activeElement);
    await events.click(screen.getByRole("button", { name: "Back to sign in" }));
    expect(screen.getByRole("button", { name: "Sign in →" })).toBeTruthy();
    await events.click(screen.getByText("Forgot the administrator password?"));
    await events.type(
      screen.getByLabelText(/Administrator email/),
      "admin@example.test",
    );
    await events.type(
      screen.getByLabelText(/Recovery code from server/),
      "a".repeat(64),
    );
    await events.type(
      screen.getByLabelText(/^New password/),
      "replacement password",
    );
    await events.type(
      screen.getByLabelText(/Confirm new password/),
      "replacement password",
    );
    await events.click(
      screen.getByRole("button", {
        name: "Reset password using recovery code",
      }),
    );
    const message = await screen.findByText(
      "Invalid, expired or already used recovery code",
    );
    const toast = message.closest('[role="alertdialog"]');
    expect(toast).not.toBeNull();
    expect(within(screen.getByRole("main")).queryByRole("alert")).toBeNull();
    if (!(toast instanceof HTMLElement))
      throw new Error("Expected an S2 toast");
    await events.click(within(toast).getByRole("button", { name: "Dismiss" }));
    await waitFor(() => {
      expect(
        screen.queryByText("Invalid, expired or already used recovery code"),
      ).toBeNull();
    });
    failRecovery = false;
    await events.click(
      screen.getByRole("button", {
        name: "Reset password using recovery code",
      }),
    );
    const success = await screen.findByText(
      "Password updated. Your recovery code has been used. Sign in with your new password.",
    );
    const successToast = success.closest('[role="alertdialog"]');
    if (!(successToast instanceof HTMLElement))
      throw new Error("Expected an S2 success toast");
    expect(screen.getByRole("button", { name: "Sign in →" })).toBeTruthy();
    expect(screen.queryByLabelText(/Recovery code from server/)).toBeNull();
    expect(
      screen.getByRole("heading", { name: "Sign in to your companion" }),
    ).toBe(document.activeElement);
    await events.click(
      within(successToast).getByRole("button", { name: "Dismiss" }),
    );
  });

  it("completes setup with S2 controls and protects the recovery confirmation", async () => {
    const events = userEvent.setup();
    mount();
    await screen.findByRole("heading", { name: "Welcome to your companion." });
    const tokenSources =
      /private first-start logs.*\/data\/setup-token.*SETUP_TOKEN/;
    expect(screen.getByText(tokenSources)).toBeTruthy();
    await events.click(screen.getByRole("button", { name: "Continue →" }));
    expect(screen.getByText(tokenSources)).toBeTruthy();
    await events.type(
      screen.getByLabelText(/Setup token/),
      "test-setup-token-at-least-24-characters",
    );
    await events.click(screen.getByRole("button", { name: "Continue →" }));
    await screen.findByRole("heading", { name: "Create your administrator." });
    await events.type(screen.getByLabelText(/Display name/), "Test Admin");
    await events.type(
      screen.getByLabelText(/Email address/),
      "admin@example.test",
    );
    await events.type(screen.getByLabelText(/^Password/), "test-only-password");
    await events.type(
      screen.getByLabelText(/Confirm password/),
      "test-only-password",
    );
    await events.click(screen.getByRole("button", { name: "Continue →" }));
    await screen.findByRole("heading", { name: "Choose your backup routine." });
    expect(
      screen.getByRole("button", { name: /Backup frequency/ }).textContent,
    ).toContain("Every day");
    await events.click(screen.getByRole("button", { name: "Continue →" }));
    await screen.findByRole("heading", { name: "Review and finish." });
    await events.click(
      screen.getByRole("checkbox", {
        name: /I have saved this backup passphrase/,
      }),
    );
    const confirmation = screen.getByLabelText(
      /Re-enter the saved backup passphrase/,
    );
    expect(confirmation.getAttribute("type")).toBe("password");
    expect(screen.queryByDisplayValue("test recovery passphrase")).toBeNull();
    await events.type(confirmation, "does-not-match");
    await events.click(
      screen.getByRole("button", { name: "Create companion" }),
    );
    await within(screen.getByRole("main")).findByRole("alert");
    expect(requests.some((request) => request.path === "/api/setup")).toBe(
      false,
    );
    await events.clear(confirmation);
    await events.type(confirmation, "test recovery passphrase");
    await events.click(
      screen.getByRole("button", { name: "Create companion" }),
    );
    await screen.findByRole("heading", { name: "Your companion is ready." });
    expect(
      requests.find((request) => request.path === "/api/setup")?.body,
    ).toEqual({
      name: "Test Admin",
      email: "admin@example.test",
      password: "test-only-password",
      settings,
      backup_passphrase_confirmation: "test recovery passphrase",
      public_url: window.location.origin,
    });
  });

  it("signs in, follows real routes, creates a backup, and clears private data on logout", async () => {
    initialized = true;
    const events = userEvent.setup();
    mount();
    await screen.findByRole("heading", { name: "Sign in to your companion" });
    await events.type(screen.getByLabelText(/Email address/), user.email);
    await events.type(screen.getByLabelText(/^Password/), "test-only-password");
    await events.click(screen.getByRole("button", { name: "Sign in →" }));
    await screen.findAllByRole("button", { name: "Account menu" });
    expect(screen.queryByText("Workspace data loaded")).toBeNull();
    expect(screen.queryByRole("button", { name: "Back up now" })).toBeNull();
    await events.click(screen.getByRole("link", { name: "Backups" }));
    expect(router.state.location.pathname).toBe("/backups");
    await screen.findByRole("heading", { name: "Backup history" });
    await screen.findByRole("list", { name: "Backup history" });
    await events.click(screen.getByRole("button", { name: "Back up now" }));
    await screen.findByText(/Backup complete.*new-test-recovery/);
    expect(requests.some((request) => request.path === "/api/backup-run")).toBe(
      true,
    );
    await events.click(screen.getByRole("link", { name: "Settings" }));
    expect(router.state.location.pathname).toBe("/settings");
    await screen.findByRole("heading", { name: "Backup settings" });
    expect(screen.queryByRole("button", { name: "Back up now" })).toBeNull();
    const settingsHelp = screen.getByRole("button", {
      name: "How backup settings apply",
    });
    expect(settingsHelp.getAttribute("aria-expanded")).toBe("false");
    settingsHelp.focus();
    await events.keyboard("{Enter}");
    expect(settingsHelp.getAttribute("aria-expanded")).toBe("true");
    await screen.findByText(
      /An active backup finishes with its original settings/,
    );
    await events.click(
      screen.getByRole("button", { name: "Save backup settings" }),
    );
    await waitFor(() => {
      expect(
        requests.find((request) => request.path === "/api/settings")?.body,
      ).toEqual(settings);
    });
    await events.click(accountMenuButton());
    await screen.findByText(user.email);
    await events.click(screen.getByRole("button", { name: "Sign out" }));
    await screen.findByRole("heading", { name: "Sign in to your companion" });
    expect(
      queryClient.getQueryCache().findAll({ queryKey: ["admin", user.id] }),
    ).toHaveLength(0);
  });

  it("streams a selected recovery file with its original passphrase", async () => {
    const events = userEvent.setup();
    const { container } = mount();
    await screen.findByRole("heading", { name: "Welcome to your companion." });
    await events.click(
      screen.getByRole("radio", { name: "Restore an existing companion" }),
    );
    await events.click(screen.getByRole("button", { name: "Continue →" }));
    await events.type(
      screen.getByLabelText(/Setup token/),
      "test-setup-token-at-least-24-characters",
    );
    await events.click(screen.getByRole("button", { name: "Continue →" }));
    await screen.findByRole("heading", { name: "Choose your recovery file." });
    const input = container.querySelector('input[type="file"]');
    if (!(input instanceof HTMLInputElement))
      throw new Error("Recovery file input missing");
    const file = new File(["test-encrypted-archive"], "recovery.tcb", {
      type: "application/octet-stream",
    });
    await events.upload(input, file);
    await events.type(
      screen.getByLabelText(/Original backup passphrase/),
      "original test passphrase",
    );
    await events.click(screen.getByRole("button", { name: "Continue →" }));
    await screen.findByRole("heading", { name: "Review and finish." });
    await events.click(
      screen.getByRole("checkbox", {
        name: /I have saved this backup passphrase/,
      }),
    );
    await events.type(
      screen.getByLabelText(/Re-enter the saved backup passphrase/),
      "test recovery passphrase",
    );
    await events.click(
      screen.getByRole("button", { name: "Restore companion" }),
    );
    await screen.findByRole("heading", { name: "Your companion is ready." });
    const payload = requests.find(
      (request) => request.path === "/api/restore",
    )?.body;
    expect(payload).toBeInstanceOf(FormData);
    if (!(payload instanceof FormData))
      throw new Error("Expected multipart restore payload");
    expect(payload.get("file")).toBe(file);
    expect(payload.get("passphrase")).toBe("original test passphrase");
    expect(payload.get("backup_passphrase_confirmation")).toBe(
      "test recovery passphrase",
    );
    expect(payload.has("account")).toBe(false);
  });

  it("offers separate access and Omni pages and keeps Omni gated until access is configured", async () => {
    initialized = true;
    authenticated = true;
    const events = userEvent.setup();
    mount();
    const accessLink = await screen.findByRole("link", {
      name: "Companion access",
    });
    expect(accessLink.getAttribute("href")).toBe("/access");
    expect(
      screen
        .getByRole("link", { name: "Omni configuration" })
        .getAttribute("href"),
    ).toBe("/omni-configuration");
    expect(screen.queryByRole("link", { name: "Identity" })).toBeNull();
    await events.click(accessLink);
    await screen.findByRole("heading", { name: "Local HTTPS" });
    expect(
      screen.queryByRole("heading", { name: "Companion access" }),
    ).toBeNull();
    await events.click(
      within(screen.getByRole("complementary")).getByRole("link", {
        name: "Omni configuration",
      }),
    );
    await screen.findByRole("heading", {
      name: "Configure Companion access first",
    });
    expect(
      screen.queryByText("Advanced settings: identity and backup credentials"),
    ).toBeNull();
  });

  it("offers a retry when the server is unreachable", async () => {
    const events = userEvent.setup();
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValueOnce(
          new Response(JSON.stringify({ error: "Temporarily unavailable" }), {
            status: 503,
          }),
        )
        .mockResolvedValue(
          new Response(JSON.stringify({ initialized: false })),
        ),
    );
    mount();
    await screen.findByText("Temporarily unavailable");
    await events.click(screen.getByRole("button", { name: "Try again" }));
    await screen.findByRole("heading", { name: "Welcome to your companion." });
  });
});
