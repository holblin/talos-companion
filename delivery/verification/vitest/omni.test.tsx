import { User } from "@react-aria/test-utils";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Provider } from "@react-spectrum/s2/Provider";
import { ToastContainer } from "@react-spectrum/s2/Toast";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, expect, it, vi } from "vitest";
import {
  CompanionAccess,
  OmniConfiguration,
  type AccessMethod,
} from "../../../client/access/AccessPages";
import type { Integration } from "../../../client/access/OmniSetup";

const pem = "-----BEGIN CERTIFICATE-----\nYWJj\n-----END CERTIFICATE-----";
const local: Integration = {
  profile: "lan",
  companion_url: "https://companion.local.test:18480",
  omni_url: "",
  s3_endpoint: "https://companion.local.test:18480",
};
const cloud: Integration = {
  profile: "cloudflare",
  companion_url: "https://companion.example.test",
  omni_url: "https://omni.example.test",
  s3_endpoint: "https://s3.example.test",
};
const tailscale: Integration = {
  profile: "tailscale",
  companion_url: "https://companion.example.ts.net",
  omni_url: "https://companion.example.ts.net:8443",
  s3_endpoint: "https://companion.example.ts.net:10000",
};
type Job = {
  id: string;
  profile: string;
  state: string;
  auth_url: string | null;
  integration: Integration | null;
  message?: string;
};
let accesses: AccessMethod[],
  issuer: string,
  job: Job | null,
  posted: { path: string; body: unknown }[],
  rejectActivation: boolean,
  rejectSave: boolean,
  rejectProvider: boolean;
let client: QueryClient;
let providers: Integration["profile"][];
let localDnsPending: boolean;
let unhealthy = false;
beforeEach(() => {
  localDnsPending = false;
  unhealthy = false;
  providers = ["cloudflare", "tailscale"];
  client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  accesses = [];
  issuer = "http://companion.local.test:18480";
  job = null;
  posted = [];
  rejectActivation = false;
  rejectSave = false;
  rejectProvider = false;
  vi.stubGlobal(
    "fetch",
    vi.fn((path: string, init?: RequestInit) => {
      const body =
        typeof init?.body === "string"
          ? (JSON.parse(init.body) as Partial<Integration> & {
              cleanup_provider?: boolean;
              primary_config?: string;
              integration?: Integration;
              migrate_address?: boolean;
            })
          : {};
      if (init?.method === "POST" || init?.method === "DELETE")
        posted.push({ path, body });
      let value: unknown = { ok: true },
        status = 200;
      if (path === "/api/recovery/evidence")
        value = { evidence: { review: null } };
      else if (path === "/api/companion/access/health") {
        value = {
          results: accesses.map((a) => ({
            integration: a.integration,
            available: !unhealthy,
            local_dns_pending: false,
          })),
        };
      } else if (path === "/api/companion/access") {
        if (init?.method === "DELETE") {
          if (body.cleanup_provider && rejectProvider) {
            return Promise.resolve(
              new Response(
                JSON.stringify({
                  error:
                    "Provider cleanup failed. Retry after checking provider permissions.",
                }),
                { status: 400 },
              ),
            );
          }
          accesses = accesses.filter((access) =>
            body.cleanup_provider
              ? access.integration.profile !== body.profile
              : access.integration.companion_url !== body.companion_url,
          );
          return Promise.resolve(
            new Response(
              JSON.stringify({
                ok: true,
                message: "Provider disconnected and cleaned up.",
              }),
            ),
          );
        }
        if (init?.method === "POST") {
          const base =
            [local, cloud, tailscale].find((i) => i.profile === body.profile) ??
            local;
          const integration = {
            ...base,
            companion_url: body.companion_url ?? base.companion_url,
          };
          if (rejectSave) {
            return Promise.resolve(
              new Response(
                JSON.stringify({
                  error: "The new address could not be verified",
                }),
                { status: 400 },
              ),
            );
          }
          accesses = [
            ...accesses.filter((a) => a.integration.profile !== body.profile),
            {
              integration,
              verified_at: 100,
              local_dns_pending: localDnsPending,
            },
          ];
        }
        value = {
          accesses,
          active_issuer: issuer,
          local_dns_pending: localDnsPending,
        };
      } else if (path === "/api/companion/check")
        value = { ok: true, local_dns_pending: localDnsPending };
      else if (path === "/api/omni")
        value = {
          integration: local,
          defaults: local,
          active_issuer: issuer,
          mounted: false,
          restart_pending: false,
        };
      else if (path === "/api/companion/local")
        value = { companion_url: local.companion_url, trust_required: true };
      else if (path === "/api/companion/activate") {
        if (rejectActivation) {
          status = 400;
          value = { error: "Endpoint verification failed" };
        } else {
          issuer = body.companion_url ?? "";
          value = { ok: true, active_issuer: issuer };
        }
      } else if (path === "/api/omni/connection") {
        if (init?.method === "POST") {
          if (body.companion_url) {
            const base = body.profile === "tailscale" ? tailscale : cloud;
            job = {
              id: "rename-1",
              profile: base.profile,
              state: rejectProvider ? "failed" : "connected",
              message: rejectProvider
                ? "Provider rejected the requested hostname"
                : "Updated",
              auth_url: null,
              integration: { ...base, companion_url: body.companion_url },
            };
            return Promise.resolve(
              new Response(JSON.stringify({ id: job.id })),
            );
          }
          job = {
            id: "job-1",
            profile: body.profile ?? "cloudflare",
            state: "authorizing",
            auth_url:
              body.profile === "cloudflare"
                ? "https://dash.cloudflare.com/argotunnel?demo"
                : "https://login.tailscale.com/a/demo",
            integration: null,
          };
          value = { id: "job-1" };
        } else
          value = {
            available: true,
            bundled: true,
            providers,
            backend_origin: "",
            saved: null,
            connection: job,
          };
      } else if (path === "/api/omni/certificate")
        value = {
          origin: "https://omni.existing.test",
          certificate: pem,
          fingerprint: "AB".repeat(32),
        };
      else if (path === "/api/omni/location")
        value = { origin: "https://omni.existing.test" };
      else if (path === "/api/omni/plan")
        value = {
          previous_address: "https://lan.test:8443",
          address_conflict:
            body.primary_config?.includes("lan.test") &&
            body.integration?.omni_url !== "https://lan.test:8443" &&
            !body.migrate_address,
          migrate_address: body.migrate_address,
          revision: "test",
          changes: ["auth.oidc.enabled"],
          callback: "https://omni.existing.test/oidc/consume",
          source_checked: true,
          mounted: false,
        };
      else if (path === "/api/omni/check")
        value = {
          checks: ["Companion", "Omni", "S3"].map((service) => ({
            service,
            ok: true,
            message: "Verified",
            endpoint: "https://demo.test",
            vantage: "Companion",
          })),
          checked_at: 100,
          omni_to_s3_verified: false,
          note: "A real backup is required",
        };
      return Promise.resolve(
        new Response(JSON.stringify(value), {
          status,
          headers: { "content-type": "application/json" },
        }),
      );
    }),
  );
});
it.each([
  [cloud, "Cloudflare"],
  [tailscale, "Tailscale"],
] as const)(
  "verifies and saves an edited %s URL from Advanced settings",
  async (integration, name) => {
    accesses = [
      { integration, verified_at: 100 },
      { integration: local, verified_at: 100 },
    ];
    issuer = local.companion_url;
    const events = userEvent.setup();
    mount();
    await events.click(
      await screen.findByRole("button", { name: `Manage ${name}` }),
    );
    await events.click(screen.getByText("Advanced settings"));
    const input = screen.getByRole("textbox", {
      name: "Companion HTTPS address",
    });
    await events.clear(input);
    const save = screen.getByRole("button", { name: "Save access method" });
    expect(save.hasAttribute("disabled")).toBe(true);
    const url =
      integration.profile === "tailscale"
        ? "https://new-companion.example.ts.net"
        : "https://new-companion.example.test";
    await events.type(input, url);
    expect(save.hasAttribute("disabled")).toBe(false);
    rejectSave = true;
    await events.click(save);
    await screen.findByText("The new address could not be verified");
    expect((input as HTMLInputElement).value).toBe(url);
    expect(accesses[0]?.integration).toEqual(integration);
    rejectSave = false;
    await events.click(
      screen.getByRole("button", { name: "Save access method" }),
    );
    await screen.findByRole("button", { name: `Manage ${name}` });
    expect(
      accesses.find((a) => a.integration.profile === integration.profile)
        ?.integration,
    ).toEqual({ ...integration, companion_url: url });
    expect(issuer).toBe(local.companion_url);
    expect(
      posted.some(
        (p) =>
          p.path === "/api/omni/connection" &&
          (p.body as Partial<Integration>).companion_url === url,
      ),
    ).toBe(true);
    expect(
      posted.filter((p) => p.path === "/api/companion/access").at(-1)?.body,
    ).toEqual({ profile: integration.profile, companion_url: url });
    expect(
      posted.filter((p) => p.path === "/api/omni/connection"),
    ).toHaveLength(1);
    expect(posted.some((p) => p.path === "/api/companion/activate")).toBe(
      false,
    );
  },
);
it("keeps the edited hostname available for retry when provider configuration fails", async () => {
  accesses = [{ integration: cloud, verified_at: 100 }];
  rejectProvider = true;
  const events = userEvent.setup();
  mount();
  await events.click(
    await screen.findByRole("button", { name: "Manage Cloudflare" }),
  );
  await events.click(screen.getByText("Advanced settings"));
  const input = screen.getByRole("textbox", {
    name: "Companion HTTPS address",
  });
  await events.clear(input);
  await events.type(input, "https://new.example.test");
  await events.click(
    screen.getByRole("button", { name: "Save access method" }),
  );
  await screen.findByText("Provider rejected the requested hostname");
  expect((input as HTMLInputElement).value).toBe("https://new.example.test");
  expect(posted.some((p) => p.path === "/api/companion/access")).toBe(false);
  expect(accesses[0]?.integration).toEqual(cloud);
});
function mount(component = <CompanionAccess />) {
  return render(
    <QueryClientProvider client={client}>
      <Provider locale="en-US">
        {component}
        <ToastContainer />
      </Provider>
    </QueryClientProvider>,
  );
}
it("saves an edited URL verified through Cloudflare while local DNS is updating", async () => {
  accesses = [{ integration: cloud, verified_at: 100 }];
  issuer = local.companion_url;
  localDnsPending = true;
  const events = userEvent.setup();
  mount();
  await events.click(
    await screen.findByRole("button", { name: "Manage Cloudflare" }),
  );
  await events.click(screen.getByText("Advanced settings"));
  const input = screen.getByRole("textbox", {
    name: "Companion HTTPS address",
  });
  await events.clear(input);
  await events.type(input, "https://companion2.example.test");
  await events.click(
    screen.getByRole("button", { name: "Save access method" }),
  );
  await screen.findByRole("button", { name: "Manage Cloudflare" });
  expect(
    screen.getByText("Cloudflare verified · local DNS updating"),
  ).toBeTruthy();
  expect(accesses[0]?.local_dns_pending).toBe(true);
  expect(accesses[0]?.integration.companion_url).toBe(
    "https://companion2.example.test",
  );
  expect(issuer).toBe(local.companion_url);
  expect(posted.filter((p) => p.path === "/api/omni/connection")).toHaveLength(
    1,
  );
  localDnsPending = false;
  await events.click(screen.getByRole("button", { name: "Check Cloudflare" }));
  await waitFor(() => {
    expect(
      screen.queryByText("Cloudflare verified · local DNS updating"),
    ).toBeNull();
  });
  expect(accesses[0]?.local_dns_pending).toBe(false);
  expect(screen.getByText("Verified access")).toBeTruthy();
});

it("explains Cloudflare-only verification before saving", async () => {
  accesses = [{ integration: cloud, verified_at: 100 }];
  localDnsPending = true;
  const events = userEvent.setup();
  mount();
  await events.click(
    await screen.findByRole("button", { name: "Manage Cloudflare" }),
  );
  await events.click(
    screen.getByRole("button", { name: "Verify Companion HTTPS" }),
  );
  await screen.findByText(
    "Companion HTTPS and identity verified through Cloudflare DNS",
  );
  expect(
    screen.getByText(/Cloudflare is ready; local DNS access is still updating/),
  ).toBeTruthy();
  expect(posted.some((p) => p.path === "/api/companion/access")).toBe(false);
});
async function selectOmni(name: string) {
  const events = userEvent.setup();
  mount(<OmniConfiguration />);
  await screen.findByRole("button", { name: "Use this access for Omni" });
  if (accesses.length === 1) return events;
  await new User()
    .createTester("Select", {
      root: await screen.findByRole("button", {
        name: /Companion access for Omni/,
      }),
    })
    .toggleOptionSelection({
      option:
        name +
        " " +
        (name === "Tailscale"
          ? tailscale
          : name === "Cloudflare"
            ? cloud
            : local
        ).companion_url,
    });
  return events;
}
it("enumerates independent access methods without an Omni prerequisite", async () => {
  accesses = [
    { integration: local, verified_at: 100 },
    { integration: tailscale, verified_at: 100 },
  ];
  issuer = local.companion_url;
  mount();
  await screen.findByRole("button", { name: "Manage Local HTTPS" });
  expect(
    screen.getByRole("button", { name: "Manage Local HTTPS" }),
  ).toBeTruthy();
  expect(screen.getByRole("button", { name: "Manage Tailscale" })).toBeTruthy();
  expect(screen.queryByRole("textbox", { name: "Omni address" })).toBeNull();
  expect(posted.map((p) => p.path)).toEqual(["/api/companion/access/health"]);
});
it("saves local access after explicit trust and verification without changing the issuer", async () => {
  const events = userEvent.setup();
  mount();
  await events.click(
    await screen.findByRole("button", { name: "Add Local HTTPS" }),
  );
  await events.click(
    screen.getByRole("button", { name: "Prepare local HTTPS" }),
  );
  await screen.findByRole("link", {
    name: "Download Companion trust certificate",
  });
  expect(
    screen.getByRole("button", { name: "Continue" }).hasAttribute("disabled"),
  ).toBe(true);
  await events.click(
    screen.getByRole("checkbox", { name: /I installed the certificate/ }),
  );
  await events.click(screen.getByRole("button", { name: "Continue" }));
  await events.click(
    screen.getByRole("button", { name: "Verify Companion HTTPS" }),
  );
  await screen.findByText("Companion HTTPS and identity verified");
  await events.click(
    screen.getByRole("button", { name: "Save access method" }),
  );
  await screen.findByRole("button", { name: "Manage Local HTTPS" });
  expect(issuer).toBe("http://companion.local.test:18480");
  expect(
    posted.some(
      (p) =>
        p.path === "/api/companion/activate" || p.path === "/api/omni/location",
    ),
  ).toBe(false);
});
it("explains an excluded connector and blocks authorization in smaller images", async () => {
  providers = ["tailscale"];
  mount();
  await screen.findByText("holblin/talos-companion:latest");
  expect(screen.queryByRole("button", { name: "Add Cloudflare" })).toBeNull();
  expect(screen.getByRole("button", { name: "Add Tailscale" })).toBeTruthy();
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(posted.some((p) => p.path === "/api/omni/connection")).toBe(false);
});

it("adds Cloudflare alongside existing methods without implicitly selecting it for Omni", async () => {
  accesses = [
    { integration: local, verified_at: 100 },
    { integration: tailscale, verified_at: 100 },
  ];
  issuer = local.companion_url;
  const events = userEvent.setup();
  mount();
  await events.click(
    await screen.findByRole("button", { name: "Add Cloudflare" }),
  );
  expect(screen.queryByRole("textbox", { name: /domain override/ })).toBeNull();
  const advanced = screen.getByRole("button", { name: "Advanced settings" });
  expect(advanced.getAttribute("aria-expanded")).toBe("false");
  await events.click(advanced);
  expect(screen.getByRole("textbox", { name: /domain override/ })).toBeTruthy();
  await events.click(advanced);
  expect(
    screen
      .getByRole("button", { name: "Continue with Cloudflare" })
      .hasAttribute("disabled"),
  ).toBe(true);
  await events.click(
    screen.getByRole("checkbox", { name: /Allow public access/ }),
  );
  await events.click(
    screen.getByRole("button", { name: "Continue with Cloudflare" }),
  );
  await screen.findByRole("link", { name: "Open Cloudflare sign-in ↗" });
  job = {
    id: "job-1",
    profile: "cloudflare",
    state: "connected",
    auth_url: null,
    integration: cloud,
  };
  await act(async () => {
    await client.invalidateQueries({ queryKey: ["omni-connection"] });
  });
  await screen.findByRole("heading", {
    name: "Verify and save Companion access",
  });

  await screen.findByText("Companion HTTPS and identity verified");
  await events.click(
    screen.getByRole("button", { name: "Save access method" }),
  );
  await screen.findByRole("button", { name: "Manage Cloudflare" });
  expect(posted.find((p) => p.path === "/api/omni/connection")?.body).toEqual({
    profile: "cloudflare",
    domain: "",
  });
  expect(posted.filter((p) => p.path === "/api/companion/check")).toHaveLength(
    1,
  );
  expect(accesses).toHaveLength(3);
  expect(issuer).toBe(local.companion_url);
});
it("blocks Omni configuration until an access method has been verified", async () => {
  accesses = [{ integration: cloud, verified_at: 0 }];
  mount(<OmniConfiguration />);
  await screen.findByRole("heading", {
    name: "Configure Companion access first",
  });
  expect(
    screen
      .getByRole("link", { name: /Set up Companion access/ })
      .getAttribute("href"),
  ).toBe("/access");
  expect(
    screen.queryByRole("button", { name: "Use this access for Omni" }),
  ).toBeNull();
});
it("requires explicit issuer consent and keeps the verified Omni address independent of Tailscale", async () => {
  accesses = [local, cloud, tailscale].map((integration) => ({
    integration,
    verified_at: 100,
  }));
  issuer = local.companion_url;
  const events = await selectOmni("Tailscale");
  expect(screen.queryByText(tailscale.s3_endpoint)).toBeNull();
  expect(
    screen
      .getByRole("button", { name: "Use this access for Omni" })
      .hasAttribute("disabled"),
  ).toBe(true);
  await events.click(
    screen.getByRole("checkbox", { name: /Use this address as the canonical/ }),
  );
  await events.click(
    screen.getByRole("button", { name: "Use this access for Omni" }),
  );
  await screen.findByRole("heading", { name: "Where do you open Omni?" });
  await events.type(
    screen.getByRole("textbox", { name: "Omni address" }),
    "omni.existing.test",
  );
  await events.click(screen.getByRole("button", { name: "Continue" }));
  await screen.findByRole("heading", { name: "Network checks passed" });
  const expected = {
    ...tailscale,
    omni_url: "https://omni.existing.test",
    s3_endpoint: tailscale.companion_url,
  };
  expect(posted.find((p) => p.path === "/api/omni/check")?.body).toEqual(
    expected,
  );
  expect(screen.queryByText(tailscale.s3_endpoint)).toBeNull();
  await events.click(screen.getByRole("button", { name: "Advanced settings" }));
  await events.click(
    screen.getByRole("button", { name: "Save verified network" }),
  );
  await waitFor(() => {
    expect(
      posted.find((p) => p.path === "/api/omni/connection/finish")?.body,
    ).toEqual(expected);
  });
  expect(accesses).toHaveLength(3);
});
it("requires fingerprint confirmation and clears imported trust on address change", async () => {
  accesses = [{ integration: local, verified_at: 100 }];
  issuer = local.companion_url;
  const events = await selectOmni("Local HTTPS");
  await events.click(
    screen.getByRole("button", { name: "Use this access for Omni" }),
  );
  const address = await screen.findByRole("textbox", { name: "Omni address" });
  await events.type(address, "omni.existing.test");

  await screen.findByText(/AB:AB:AB/);
  const field = screen.getByRole("textbox", {
    name: /Public trust certificate/,
  });
  expect(field.textContent).toBe("");
  expect(posted.some((p) => p.path === "/api/omni/location")).toBe(false);
  screen.getByRole("button", { name: "Use certificate and continue" });
  await events.type(address, "2");
  expect(screen.queryByText(/AB:AB:AB/)).toBeNull();
  expect(field.textContent).toBe("");
  const picker = document.querySelector<HTMLInputElement>('input[type="file"]');
  if (!picker) throw new Error("Missing certificate picker");
  const file = new File([pem], "root.crt");
  Object.defineProperty(file, "text", { value: () => Promise.resolve(pem) });
  await events.upload(picker, file);
  await screen.findByText("root.crt");
  await events.click(screen.getByRole("button", { name: "Continue" }));
  await waitFor(() => {
    expect(posted.find((p) => p.path === "/api/omni/location")?.body).toEqual({
      address: "omni.existing.test2",
      certificate: pem,
    });
  });
});
it("rechecks a saved access method before it can be used for Omni", async () => {
  accesses = [{ integration: local, verified_at: 100 }];
  issuer = local.companion_url;
  rejectActivation = true;
  const events = await selectOmni("Local HTTPS");
  await events.click(
    screen.getByRole("button", { name: "Use this access for Omni" }),
  );
  await screen.findByText("Endpoint verification failed");
  expect(screen.queryByRole("textbox", { name: "Omni address" })).toBeNull();
  expect(posted.some((p) => p.path === "/api/companion/activate")).toBe(true);
});

it("keeps manual Cloudflare domain entry under Advanced and displays actionable failures", async () => {
  job = {
    id: "failed",
    profile: "cloudflare",
    state: "failed",
    auth_url: null,
    integration: null,
    message:
      "Couldn’t detect the domain. Open Advanced settings and try again.",
  };
  const events = userEvent.setup();
  mount();
  await events.click(
    await screen.findByRole("button", { name: "Add Cloudflare" }),
  );
  await screen.findByText(/Couldn’t detect the domain/);
  await events.click(screen.getByText("Advanced settings"));
  await events.type(
    screen.getByRole("textbox", { name: /domain override/ }),
    "example.test",
  );
  await events.click(
    screen.getByRole("checkbox", { name: /Allow public access/ }),
  );
  await events.click(
    screen.getByRole("button", { name: "Continue with Cloudflare" }),
  );
  await screen.findByRole("link", { name: "Open Cloudflare sign-in ↗" });
  expect(posted.find((p) => p.path === "/api/omni/connection")?.body).toEqual({
    profile: "cloudflare",
    domain: "example.test",
  });
});

it("publishes an alternate address only through the separate sharing control", async () => {
  accesses = [
    { integration: local, verified_at: 100 },
    { integration: cloud, verified_at: 100 },
  ];
  issuer = local.companion_url;
  const events = userEvent.setup();
  mount();
  const share = await screen.findByRole<HTMLInputElement>("checkbox", {
    name: /Show this address to everyone/,
  });
  expect(share.checked).toBe(false);
  await events.click(share);
  await waitFor(() => {
    expect(
      posted.find((p) => p.path === "/api/companion/access/visibility")?.body,
    ).toEqual({
      profile: "cloudflare",
      companion_url: cloud.companion_url,
      show_on_sign_in: true,
    });
  });
});
it("proposes the browser URL and verifies consent before migrating a saved public URL", async () => {
  accesses = [
    { integration: local, verified_at: 100 },
    { integration: cloud, verified_at: 100 },
  ];
  issuer = local.companion_url;
  const events = userEvent.setup();
  mount();
  await screen.findByText(/You’re using a different address/);
  const address = await screen.findByRole("region", {
    name: cloud.companion_url,
  });
  const migrate = within(address).getByRole<HTMLButtonElement>("button", {
    name: "Migrate public URL",
  });
  expect(migrate.disabled).toBe(true);
  await events.click(
    within(address).getByRole("checkbox", { name: /I tested this URL/ }),
  );
  await events.click(screen.getByRole("button", { name: "Check saved URLs" }));
  const rechecked = await within(address).findByRole<HTMLButtonElement>(
    "button",
    {
      name: "Migrate public URL",
    },
  );
  expect(rechecked.disabled).toBe(true);
  await events.click(
    within(address).getByRole("checkbox", { name: /I tested this URL/ }),
  );
  await events.click(rechecked);
  await waitFor(() => {
    expect(issuer).toBe(cloud.companion_url);
  });
  expect(
    accesses.some((a) => a.integration.companion_url === local.companion_url),
  ).toBe(true);
});
it("checks old URLs automatically and proposes migration or removal when unavailable", async () => {
  accesses = [{ integration: cloud, verified_at: 100 }];
  unhealthy = true;
  mount();
  const address = await screen.findByRole("region", {
    name: cloud.companion_url,
  });
  await within(address).findByText(/Unavailable — check routing/);
  expect(
    within(address).queryByRole("button", { name: "Migrate public URL" }),
  ).toBeNull();
  expect(
    within(address).getByRole<HTMLButtonElement>("button", { name: "Remove" })
      .disabled,
  ).toBe(false);
});

it.each([
  [cloud, "Cloudflare"],
  [tailscale, "Tailscale"],
] as const)(
  "offers saved-only removal and confirmed cleanup for %s",
  async (integration, name) => {
    accesses = [
      { integration: local, verified_at: 100 },
      { integration, verified_at: 100 },
    ];
    issuer = local.companion_url;
    const events = userEvent.setup();
    mount();
    const address = await screen.findByRole("region", {
      name: integration.companion_url,
    });
    await events.click(within(address).getByRole("button", { name: "Remove" }));
    await screen.findByText(/Provider tunnels keep running/);
    await events.click(screen.getByRole("button", { name: "Cancel" }));
    expect(
      posted.filter((request) => request.path === "/api/companion/access"),
    ).toHaveLength(0);
    await events.click(
      within(address).getByRole("button", { name: `Disconnect ${name}` }),
    );
    const dialog = await screen.findByRole("alertdialog", {
      name: `Disconnect ${name} and clean up?`,
    });
    expect(within(dialog).getByText(/Omni and backups/)).toBeTruthy();
    await events.click(
      within(dialog).getByRole("button", { name: `Disconnect ${name}` }),
    );
    await waitFor(() => {
      expect(accesses).toHaveLength(1);
    });
    expect(
      posted.find((request) => request.path === "/api/companion/access")?.body,
    ).toEqual({
      profile: integration.profile,
      companion_url: integration.companion_url,
      cleanup_provider: true,
    });
  },
);

it("does not request provider cleanup when only removing the saved URL", async () => {
  accesses = [{ integration: cloud, verified_at: 100 }];
  const events = userEvent.setup();
  mount();
  const address = await screen.findByRole("region", {
    name: cloud.companion_url,
  });
  await events.click(within(address).getByRole("button", { name: "Remove" }));
  const dialog = await screen.findByRole("alertdialog", {
    name: "Remove public URL?",
  });
  await events.click(within(dialog).getByRole("button", { name: "Remove" }));
  await waitFor(() => {
    expect(accesses).toHaveLength(0);
  });
  expect(
    posted.find((request) => request.path === "/api/companion/access")?.body,
  ).toEqual({ profile: cloud.profile, companion_url: cloud.companion_url });
});

it("preserves saved addresses when provider cleanup fails", async () => {
  accesses = [{ integration: cloud, verified_at: 100 }];
  rejectProvider = true;
  const events = userEvent.setup();
  mount();
  const address = await screen.findByRole("region", {
    name: cloud.companion_url,
  });
  await events.click(
    within(address).getByRole("button", { name: "Disconnect Cloudflare" }),
  );
  const dialog = await screen.findByRole("alertdialog", {
    name: "Disconnect Cloudflare and clean up?",
  });
  await events.click(
    within(dialog).getByRole("button", { name: "Disconnect Cloudflare" }),
  );
  await screen.findByText(/Provider cleanup failed/);
  expect(accesses).toHaveLength(1);
});

it("blocks cleanup of every alias on the active provider", async () => {
  const alias = { ...cloud, companion_url: "https://alias.example.test" };
  accesses = [
    { integration: cloud, verified_at: 100 },
    { integration: alias, verified_at: 100 },
  ];
  issuer = cloud.companion_url;
  mount();
  const address = await screen.findByRole("region", {
    name: alias.companion_url,
  });
  expect(
    within(address).getByRole<HTMLButtonElement>("button", {
      name: "Disconnect Cloudflare",
    }).disabled,
  ).toBe(true);
  expect(
    within(address).getByRole<HTMLButtonElement>("button", { name: "Remove" })
      .disabled,
  ).toBe(false);
});

it("keeps the offline rehearsal independent of provider checks and issuer changes", async () => {
  accesses = [
    { integration: local, verified_at: 100 },
    { integration: cloud, verified_at: 100 },
  ];
  issuer = cloud.companion_url;
  unhealthy = true;
  const events = userEvent.setup();
  mount();
  await events.click(await screen.findByText("Network repair and rehearsal"));
  await screen.findByText(/Companion check of the active issuer · Unavailable/);
  const checks = within(
    screen.getByRole("group", { name: /Owner confirmations/ }),
  );
  expect(checks.getAllByRole("checkbox")).toHaveLength(4);
  await events.click(checks.getByRole("checkbox", { name: /Owner browser/ }));
  screen.getByText("1 of 4 confirmed by owner");
  expect(issuer).toBe(cloud.companion_url);
  expect(posted.map((p) => p.path)).toEqual(["/api/companion/access/health"]);
  await events.click(screen.getByRole("button", { name: "Reset rehearsal" }));
  screen.getByText("0 of 4 confirmed by owner");
  await events.click(checks.getByRole("checkbox", { name: /Signed upload/ }));
  issuer = local.companion_url;
  unhealthy = false;
  await act(async () => {
    await client.invalidateQueries({ queryKey: ["companion-access"] });
    await client.invalidateQueries({ queryKey: ["public-url-health"] });
  });
  await events.click(screen.getByText("Network repair and rehearsal"));
  await screen.findByText(/Companion check of the active issuer · Available/);
  screen.getByText("0 of 4 confirmed by owner");
});

it("offers local preparation when no saved route can be checked", async () => {
  const events = userEvent.setup();
  mount();
  await events.click(await screen.findByText("Network repair and rehearsal"));
  screen.getByText(/No Local HTTPS address saved/);
  screen.getByText(/Companion check of the active issuer · No result/);
  expect(posted).toEqual([]);
});

it("automatically previews trust, connects once and keeps the verified Omni address with Cloudflare", async () => {
  accesses = [{ integration: cloud, verified_at: 100 }];
  issuer = cloud.companion_url;
  const user = userEvent.setup();
  mount(<OmniConfiguration />);
  const use = await screen.findByRole("button", {
    name: "Use this access for Omni",
  });
  expect(
    screen.queryByRole("button", { name: /Companion access for Omni/ }),
  ).toBeNull();
  expect(screen.getByText("Step 1 of 6 · Access")).toBeTruthy();
  await user.click(use);
  await user.type(
    await screen.findByRole("textbox", { name: "Omni address" }),
    "omni.existing.test",
  );
  expect(screen.getByText("Step 2 of 6 · Connect")).toBeTruthy();
  await user.click(
    await screen.findByRole(
      "button",
      { name: "Use certificate and continue" },
      { timeout: 3000 },
    ),
  );
  await screen.findByText("Step 3 of 6 · Review");
  expect(
    posted.filter((p) => p.path === "/api/omni/location").map((p) => p.body),
  ).toEqual([{ address: "omni.existing.test", certificate: pem }]);
  expect(posted.find((p) => p.path === "/api/omni/check")?.body).toEqual({
    ...cloud,
    omni_url: "https://omni.existing.test",
    s3_endpoint: cloud.companion_url,
  });
  const input = document.querySelector<HTMLInputElement>("input[type=file]");
  if (!input) throw new Error("Missing file picker");
  const file = new File(["auth: {}"], "omni.yaml");
  Object.defineProperty(file, "text", {
    value: () => Promise.resolve("auth: {}"),
  });
  await user.upload(input, file);
  await screen.findByText("Your updated omni.yaml");
  expect(
    screen
      .getByRole("button", { name: "Download reviewed omni.yaml" })
      .hasAttribute("disabled"),
  ).toBe(true);
  expect(posted.filter((p) => p.path === "/api/omni/plan")).toHaveLength(1);
  expect(
    posted.some(
      (p) =>
        p.path === "/api/omni/connection/finish" ||
        p.path === "/api/omni/existing/config",
    ),
  ).toBe(false);

  expect(screen.queryByText(/Advertise https/)).toBeNull();
  const other = new File(["services: {}"], "existing.yaml");
  Object.defineProperty(other, "text", {
    value: () =>
      Promise.resolve(
        "services: {api: {advertisedURL: https://lan.test:8443}}",
      ),
  });
  await user.upload(input, other);
  await screen.findByText("Omni addresses differ");
  expect(
    screen.queryByRole("button", { name: "Download reviewed omni.yaml" }),
  ).toBeNull();
  await user.click(screen.getByRole("button", { name: /Keep and check/ }));
  await screen.findByText("Your updated omni.yaml");
  expect(
    posted.filter((p) => p.path === "/api/omni/check").at(-1)?.body,
  ).toMatchObject({ omni_url: "https://lan.test:8443" });
  expect(screen.queryByText(/Advertise https/)).toBeNull();
});
