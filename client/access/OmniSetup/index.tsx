import OmniHostApply from "../OmniHostApply";
import OmniProgress from "../OmniProgress";
import { downloadOmni } from "../omniDownloads";
import Panel from "../../components/Panel";
import {
  Disclosure,
  DisclosureTitle,
  DisclosurePanel,
} from "@react-spectrum/s2/Disclosure";
import { Link } from "@react-spectrum/s2/Link";
import { documentClass } from "../../components/layout";
import FilePicker from "../../components/FilePicker";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useTask } from "../../shell/useTask";
import { classes } from "../../components/layout";
import { TextArea } from "@react-spectrum/s2/TextArea";
import { TextField } from "@react-spectrum/s2/TextField";
import { Button } from "@react-spectrum/s2/Button";
import { ButtonGroup } from "@react-spectrum/s2/ButtonGroup";
import { Checkbox } from "@react-spectrum/s2/Checkbox";
import { StatusLight } from "@react-spectrum/s2/StatusLight";
import { ToastQueue } from "@react-spectrum/s2/Toast";
import { style } from "@react-spectrum/s2/style" with { type: "macro" };
import { useEffect, useRef, useState } from "react";
import { api } from "../../shell/api";
import {
  waitForCompanion,
  cloudflareDnsPendingMessage,
  type CompanionVerification,
} from "../verifyCompanion";

export type Profile = "lan" | "cloudflare" | "tailscale";
type CertificatePreview = {
  is_ca: boolean;
  origin: string;
  fingerprint: string;
  certificate: string;
};
function publicPem(value: string) {
  return (
    /^-----BEGIN CERTIFICATE-----\s+[a-zA-Z0-9+/=\s]+-----END CERTIFICATE-----$/.test(
      value.trim(),
    ) && value.length <= 32768
  );
}
export type Integration = {
  profile: Profile;
  companion_url: string;
  omni_url: string;
  s3_endpoint: string;
};
type Status = {
  integration: Integration;
  defaults: Integration;
  active_issuer: string;
  mounted: boolean;
  restart_pending: boolean;
};
type Connection = {
  available: boolean;
  bundled: boolean;
  providers: Profile[];
  backend_origin: string;
  saved: Integration | null;
  connection: null | {
    id: string;
    profile: Profile;
    state: string;
    message: string;
    auth_url: string | null;
    integration: Integration | null;
  };
};
type Checks = {
  checked_at: number;
  checks: {
    service: string;
    endpoint: string;
    ok: boolean;
    message: string;
    vantage: string;
  }[];
  note: string;
  omni_to_s3_verified: boolean;
};
type Plan = {
  address_conflict: boolean;
  migrate_address: boolean;
  previous_address: string | null;
  previous_provider: string | null;
  revision: string;
  changes: string[];
  overlay: string;
  s3_resource: string;
  mounted: boolean;
  source_checked: boolean;
  callback: string;
  note: string;
};
function download(name: string, content: string) {
  const url = URL.createObjectURL(
    new Blob([content], { type: "application/yaml" }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 0);
}
export default function SetupFlow({
  mode,
  initial,
  onDone,
  onExport,
}: {
  mode: "access" | "omni";
  initial: Integration;
  onDone: () => void;
  onExport?: () => void;
}) {
  const queryClient = useQueryClient();
  const integration = useQuery({
    queryKey: ["omni"],
    queryFn: () => api<Status>("/api/omni"),
  });
  const status = integration.data ?? null;
  const [draft, setSettings] = useState(initial);
  const settings = { ...draft, s3_endpoint: draft.companion_url };
  const [companionVerified, setCompanionVerified] = useState(false);
  const [companionDnsPending, setCompanionDnsPending] = useState(false);
  const [autoCheck, setAutoCheck] = useState<Integration | null>(null);
  const [checkingCompanion, setCheckingCompanion] = useState(false);
  const [companionHint, setCompanionHint] = useState("");
  useEffect(() => {
    if (!autoCheck) return;
    const endpoints = autoCheck;
    const controller = new AbortController();
    const cancelled = () => controller.signal.aborted;
    async function check() {
      setCheckingCompanion(true);
      setCompanionHint("");
      try {
        if (
          await waitForCompanion(endpoints, controller.signal, (result) => {
            setCompanionDnsPending(!!result.local_dns_pending);
            setCompanionHint(
              result.local_dns_pending
                ? "Cloudflare is ready; local DNS access is still updating. Save this address to keep the verified Cloudflare configuration."
                : "",
            );
          })
        )
          setCompanionVerified(true);
      } catch (error) {
        if (!cancelled())
          setCompanionHint(
            error instanceof Error
              ? error.message
              : "Companion HTTPS verification failed",
          );
      } finally {
        if (!cancelled()) setCheckingCompanion(false);
      }
    }
    void check();
    return () => {
      controller.abort();
    };
  }, [autoCheck]);
  const [trustInstalled, setTrustInstalled] = useState(false);
  const [localPrepared, setLocalPrepared] = useState(false);
  const [step, setStep] = useState(
    mode === "access"
      ? initial.companion_url.startsWith("https://")
        ? 3
        : 2
      : 4,
  );
  const [omniAddress, setOmniAddress] = useState<string | null>(null);
  const [certificate, setCertificate] = useState("");
  const [preview, setPreview] = useState<CertificatePreview | null>(null);
  const [certFile, setCertFile] = useState<File | null>(null);
  function changeCertificate(value: string, file: File | null = null) {
    setPreview(null);
    setCertFile(file);
    setCertificate(value);
  }
  const [domain, setDomain] = useState("");
  const [authorized, setAuthorized] = useState(false);
  const [checks, setChecks] = useState<Checks | null>(null);
  const [checking, setChecking] = useState(false);
  async function verify(endpoints: Integration) {
    setChecking(true);
    setChecks(null);
    try {
      setChecks(await api<Checks>("/api/omni/check", endpoints));
    } finally {
      setChecking(false);
    }
  }
  const connection = useQuery({
    queryKey: ["omni-connection"],
    queryFn: () => api<Connection>("/api/omni/connection"),
    refetchInterval: (query) =>
      ["starting", "authorizing", "configuring"].includes(
        query.state.data?.connection?.state ?? "",
      )
        ? 2000
        : query.state.data?.bundled && !query.state.data.available
          ? 2000
          : false,
  });
  const job = connection.data?.connection;
  const providerIncluded =
    connection.data?.providers.includes(settings.profile) ?? false;
  const appliedConnection = useRef("");
  const startedConnection = useRef("");
  const configuredAccess = useRef(initial);
  useEffect(() => {
    if (
      mode === "access" &&
      job?.profile === initial.profile &&
      job.state === "connected" &&
      job.integration &&
      status &&
      appliedConnection.current !== job.id
    ) {
      appliedConnection.current = job.id;
      if (startedConnection.current === job.id || !initial.companion_url) {
        setStep(3);
        setSettings(job.integration);
        configuredAccess.current = job.integration;
        setChecks(null);
        setPlan(null);
        setAccepted(false);
        setCompanionVerified(false);
        if (job.profile === "cloudflare") setAutoCheck(job.integration);
      }
    }
  }, [job, status, mode, initial.profile, initial.companion_url]);
  const connecting = ["starting", "authorizing", "configuring"].includes(
    job?.state ?? "",
  );
  const [importFile, setImportFile] = useState<File | null>(null);
  const [source, setSource] = useState("");
  const [plan, setPlan] = useState<Plan | null>(null);
  const [accepted, setAccepted] = useState(false);
  const { busy, notice, setNotice, work } = useTask({ toastErrors: true });
  const updateController = useRef<AbortController | null>(null);
  const pendingVerification = useRef(false);
  useEffect(() => () => updateController.current?.abort(), []);
  async function saveAccess() {
    let endpoints = settings;
    const controller = new AbortController();
    const cancelled = () => controller.signal.aborted;
    updateController.current = controller;
    if (
      settings.profile !== "lan" &&
      settings.companion_url.trim().replace(/\/$/, "") !==
        configuredAccess.current.companion_url.trim().replace(/\/$/, "")
    ) {
      if (
        settings.profile === "tailscale" &&
        window.location.hostname ===
          new URL(initial.companion_url || settings.companion_url).hostname
      ) {
        throw new Error(
          "Open Companion through Local HTTPS or Cloudflare before renaming Tailscale, so this page stays connected during the update.",
        );
      }
      setAutoCheck(null);
      setCompanionVerified(false);
      setNotice(`Updating ${provider} configuration…`);
      const { id } = await api<{ id: string }>("/api/omni/connection", {
        profile: settings.profile,
        companion_url: settings.companion_url.trim(),
      });
      const deadline = Date.now() + 600_000;
      let configured = false;
      while (Date.now() < deadline) {
        if (cancelled()) return;
        const current = await api<Connection>("/api/omni/connection");
        if (cancelled()) return;
        const update = current.connection;
        if (update?.id === id) {
          if (["failed", "expired"].includes(update.state))
            throw new Error(update.message);
          if (update.state === "connected" && update.integration) {
            endpoints = update.integration;
            configuredAccess.current = endpoints;
            pendingVerification.current = true;
            setSettings(endpoints);
            configured = true;
            break;
          }
          setNotice(update.message || `Updating ${provider} configuration…`);
        }
        await new Promise((resolve) => setTimeout(resolve, 2000));
      }
      if (!configured)
        throw new Error(
          "Provider update timed out. Check the connection and try saving again.",
        );
    }
    if (pendingVerification.current) {
      setNotice(
        "Provider updated. Waiting for DNS caches and HTTPS certificates (up to 10 minutes), then verifying this Companion…",
      );
      if (!(await waitForCompanion(endpoints, controller.signal))) return;
    }
    const saved = await api<CompanionVerification>("/api/companion/access", {
      profile: endpoints.profile,
      companion_url: endpoints.companion_url,
    });
    pendingVerification.current = false;
    await queryClient.invalidateQueries({ queryKey: ["companion-access"] });
    ToastQueue.positive(
      saved.local_dns_pending
        ? cloudflareDnsPendingMessage
        : "Companion access saved. Your other methods and Omni issuer are unchanged.",
    );
    onDone();
  }
  function change(name: keyof Integration, value: string) {
    setSettings((previous) => ({ ...previous, [name]: value }));
    setPlan(null);
    setChecks(null);
    setAccepted(false);
    setNotice("");
  }

  const address = omniAddress ?? connection.data?.backend_origin ?? "";
  const [lookup, setLookup] = useState<"idle" | "pending" | "unavailable">(
    "idle",
  );
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    const candidate = address.trim();
    if (
      step !== 4 ||
      busy ||
      certificate.trim() ||
      preview ||
      !candidate ||
      candidate.endsWith(":") ||
      /^http:\/\//i.test(candidate)
    )
      return;
    let current = true;
    const timer = window.setTimeout(() => {
      setLookup("pending");
      void api<CertificatePreview>("/api/omni/certificate", {
        address: candidate,
      }).then(
        (result) => {
          if (!current) return;
          setOmniAddress(candidate);
          setPreview(result);
          setLookup("idle");
        },
        () => {
          if (current) setLookup("unavailable");
        },
      );
    }, 600);
    return () => {
      current = false;
      window.clearTimeout(timer);
    };
  }, [step, busy, address, certificate, preview, retry]);
  const allReady =
    checks?.checks.length === 3 && checks.checks.every((result) => result.ok);
  const reviewed =
    source.trim() && plan
      ? {
          integration: settings,
          primary_config: source,
          revision: plan.revision,
          migrate_address: plan.migrate_address,
        }
      : null;
  async function completeReview(message: string) {
    setAccepted(false);
    setNotice(message);
    await queryClient.invalidateQueries({ queryKey: ["admin"] });
    await queryClient.invalidateQueries({ queryKey: ["omni-connection"] });
    onExport?.();
  }
  const provider =
    settings.profile === "cloudflare" ? "Cloudflare" : "Tailscale";
  const addresses = (
    <dl>
      {(
        [
          ["companion_url", "Companion"],
          ["omni_url", "Omni"],
          ["s3_endpoint", "Backup receiver"],
        ] as const
      ).map(([name, label]) => (
        <div key={name}>
          <dt className={documentClass("dt")}>{label}</dt>
          <dd className={documentClass("dd")}>
            {settings[name] || "We’ll configure this automatically."}
          </dd>
        </div>
      ))}
    </dl>
  );
  const Container = mode === "omni" ? Panel : "section";
  return (
    <Container>
      {mode === "omni" ? (
        <OmniProgress step={step === 5 && allReady ? 2 : 1} />
      ) : (
        <p className={documentClass("p")}>
          {step === 2
            ? "Step 1 of 2 · Prepare HTTPS"
            : "Step 2 of 2 · Verify and save"}
        </p>
      )}
      {integration.error && (
        <p className={documentClass("p")} role="alert">
          {integration.error.message}
        </p>
      )}
      {step === 2 && settings.profile === "lan" && (
        <>
          <h3 className={documentClass("h3")}>Prepare local HTTPS</h3>
          <p className={documentClass("p")}>
            Companion creates a certificate on its existing web port. Install
            its public trust certificate on your devices and on the Omni host
            before using it for sign-in. Local access requires Omni to reach
            this network. If you opened this page through a cloud route, enter
            your local hostname or IP under Advanced settings before preparing
            HTTPS.
          </p>
          <Button
            variant="accent"
            isDisabled={busy}
            onPress={() => {
              void work(async () => {
                const url = new URL(
                  settings.companion_url.startsWith("https://")
                    ? settings.companion_url
                    : window.location.origin,
                );
                const port =
                  url.port || (url.protocol === "http:" ? "80" : "443");
                url.protocol = "https:";
                url.port = port;
                const result = await api<{ companion_url: string }>(
                  "/api/companion/local",
                  { profile: "lan", companion_url: url.origin },
                );
                setSettings({
                  ...settings,
                  companion_url: result.companion_url,
                  s3_endpoint: result.companion_url,
                });
                setLocalPrepared(true);
                setCompanionVerified(false);
              });
            }}
          >
            Prepare local HTTPS
          </Button>
          {localPrepared && (
            <>
              <p className={documentClass("p")}>
                <Link href="/api/companion/ca" download>
                  Download Companion trust certificate
                </Link>
              </p>
              <p className={documentClass("p")}>
                Import this certificate into your operating system’s trusted
                root certificates. On the Omni host, add it to the trust store
                used by Omni. Then open the HTTPS address and confirm it loads
                without a certificate warning.
              </p>
              <p className={documentClass("p")}>
                <Link
                  href={settings.companion_url}
                  target="_blank"
                  rel="noreferrer"
                >
                  Open Companion over HTTPS ↗
                </Link>
              </p>
              <Checkbox
                isSelected={trustInstalled}
                onChange={setTrustInstalled}
              >
                I installed the certificate and opened Companion over HTTPS
                without a warning.
              </Checkbox>
            </>
          )}
          <Disclosure styles={style({ marginY: 24 })}>
            <DisclosureTitle>Advanced settings</DisclosureTitle>
            <DisclosurePanel>
              <TextField
                label="Companion HTTPS address"
                value={settings.companion_url}
                onChange={(value) => {
                  change("companion_url", value);
                  setCompanionVerified(false);
                }}
                description="Use an existing trusted reverse proxy if you already have one. A local certificate uses the same published port as this page."
              />
            </DisclosurePanel>
          </Disclosure>
          <ButtonGroup slot={null}>
            <Button
              variant="secondary"
              onPress={() => {
                onDone();
              }}
            >
              Back
            </Button>
            <Button
              variant="accent"
              isDisabled={
                busy ||
                (localPrepared && !trustInstalled) ||
                !settings.companion_url.startsWith("https://")
              }
              onPress={() => {
                setStep(3);
              }}
            >
              Continue
            </Button>
          </ButtonGroup>
        </>
      )}
      {step === 3 && mode === "access" && (
        <>
          <h3 className={documentClass("h3")}>
            Verify and save Companion access
          </h3>
          <p className={documentClass("p")}>
            <code className={documentClass("code")}>
              {settings.companion_url}
            </code>
          </p>
          <p className={documentClass("p")}>
            We verify HTTPS, this installation’s identity, OpenID discovery and
            signing keys when you save. Saving this method keeps every other
            access method and the active Omni issuer unchanged.
          </p>
          <Button
            variant="secondary"
            isDisabled={busy || checkingCompanion}
            onPress={() => {
              void work(async () => {
                setCompanionVerified(false);
                const result = await api<CompanionVerification>(
                  "/api/companion/check",
                  {
                    profile: settings.profile,
                    companion_url: settings.companion_url,
                  },
                );
                setCompanionDnsPending(!!result.local_dns_pending);
                setCompanionHint(
                  result.local_dns_pending
                    ? "Cloudflare is ready; local DNS access is still updating. Save this address to keep the verified Cloudflare configuration."
                    : "",
                );
                setCompanionVerified(true);
              });
            }}
          >
            {checkingCompanion
              ? "Checking Companion HTTPS…"
              : "Verify Companion HTTPS"}
          </Button>
          {checkingCompanion && (
            <p className={documentClass("p")} role="status">
              The tunnel is ready. Checking HTTPS and this Companion’s identity
              automatically…
            </p>
          )}
          {companionHint && (
            <p className={documentClass("p")} role="status">
              {companionHint}
            </p>
          )}
          {companionVerified && (
            <StatusLight variant="positive">
              {companionDnsPending
                ? "Companion HTTPS and identity verified through Cloudflare DNS"
                : "Companion HTTPS and identity verified"}
            </StatusLight>
          )}
          <Disclosure styles={style({ marginY: 24 })}>
            <DisclosureTitle>Advanced settings</DisclosureTitle>
            <DisclosurePanel>
              <TextField
                label="Companion HTTPS address"
                value={settings.companion_url}
                isDisabled={busy}
                description={
                  settings.profile === "lan"
                    ? "Choose Save access method to verify and save this address. It must already route to this Companion."
                    : settings.profile === "cloudflare"
                      ? "Saving updates Cloudflare DNS and tunnel routes, then verifies HTTPS. Choose a subdomain of your approved domain. Existing routes remain available."
                      : "Saving renames this Tailscale device and updates Companion, Omni and backup addresses. Use Local HTTPS or Cloudflare for this change so the page stays connected. Change only the device name within your current tailnet. If Omni uses this device as its issuer, select another verified access method first."
                }
                onChange={(value) => {
                  setAutoCheck(null);
                  setCheckingCompanion(false);
                  setCompanionHint("");
                  change("companion_url", value);
                  setCompanionVerified(false);
                }}
              />
            </DisclosurePanel>
          </Disclosure>
          <ButtonGroup slot={null}>
            <Button
              variant="secondary"
              isDisabled={busy}
              onPress={() => {
                setStep(2);
              }}
            >
              Back
            </Button>
            <Button
              variant="accent"
              isDisabled={
                busy ||
                checkingCompanion ||
                !settings.companion_url.trim().startsWith("https://")
              }
              onPress={() => {
                void work(async () => {
                  await saveAccess();
                });
              }}
            >
              {busy ? "Verifying and saving…" : "Save access method"}
            </Button>
          </ButtonGroup>
        </>
      )}
      {step === 4 && (
        <>
          <h3 className={documentClass("h3")}>Where do you open Omni?</h3>
          <p className={documentClass("p")}>
            Companion · {settings.companion_url}
          </p>
          <TextField
            label="Omni address"
            value={address}
            onChange={(value) => {
              setOmniAddress(value);
              setLookup("idle");
              changeCertificate("");
            }}
            placeholder="omni.example.com"
            isDisabled={busy}
            description="A hostname is enough. You can also paste a complete web address."
            styles={style({ width: "full", marginY: 12 })}
          />
          <p className={documentClass("p")} role="status">
            {lookup === "pending" && !certificate
              ? "Checking for a private certificate…"
              : lookup === "unavailable" && !certificate
                ? "No private certificate retrieved. Continue for publicly trusted HTTPS, or supply a public PEM below."
                : "Companion looks for a private certificate automatically. You can also supply a public PEM."}
          </p>
          {lookup === "unavailable" && !certificate && (
            <Button
              variant="secondary"
              isDisabled={busy}
              onPress={() => {
                setRetry((n) => n + 1);
              }}
            >
              Retry certificate lookup
            </Button>
          )}
          {preview && (
            <div className={classes("recovery-box")}>
              <p className={documentClass("p")}>
                {preview.is_ca
                  ? "Omni supplied a root CA. Compare this SHA-256 fingerprint with the root CA on the Omni host. Trusting it also trusts other certificates it signs."
                  : "Compare this SHA-256 fingerprint with the self-signed server certificate on the Omni host."}{" "}
                Use a trusted connection and proceed only if they match.
              </p>
              <p className={documentClass("p")}>{preview.origin}</p>
              <code className={style({ overflowWrap: "anywhere" })}>
                {preview.fingerprint.match(/.{2}/g)?.join(":")}
              </code>
            </div>
          )}
          <FilePicker
            label="Select public certificate"
            acceptedFileTypes={[".pem", ".crt", ".cer"]}
            isDisabled={busy}
            file={certFile}
            onChange={(file) => {
              if (file)
                void work(async () => {
                  changeCertificate("");
                  if (file.size > 32768)
                    throw new Error("Certificate exceeds 32 KiB.");
                  const pem = await file.text();
                  if (!publicPem(pem))
                    throw new Error(
                      "Select one public PEM certificate without a private key.",
                    );
                  changeCertificate(pem, file);
                });
            }}
          />
          <TextArea
            label="Public trust certificate (optional)"
            value={certificate}
            onChange={(value) => {
              changeCertificate(value);
            }}
            isDisabled={busy}
            isInvalid={!!certificate.trim() && !publicPem(certificate)}
            errorMessage="Enter one public PEM certificate up to 32 KiB. Never include a private key."
            description="Continue checks HTTPS before saving this certificate. Never paste a private key."
            styles={style({ width: "full", marginY: 12 })}
          />
          <ButtonGroup slot={null}>
            <Button
              variant="secondary"
              isDisabled={busy}
              onPress={() => {
                onDone();
              }}
            >
              Back
            </Button>
            <Button
              variant="accent"
              isDisabled={
                busy ||
                !address.trim() ||
                (lookup === "pending" && !certificate.trim()) ||
                (!!certificate.trim() && !publicPem(certificate))
              }
              onPress={() => {
                void work(async () => {
                  const result = await api<{ origin: string }>(
                    "/api/omni/location",
                    {
                      address: address.trim(),
                      certificate: preview?.certificate ?? certificate,
                    },
                  );
                  setOmniAddress(result.origin);
                  setPlan(null);
                  setAccepted(false);
                  const endpoints = {
                    ...settings,
                    omni_url: result.origin,
                  };
                  setSettings(endpoints);
                  setStep(5);
                  await verify(endpoints);
                });
              }}
            >
              {busy
                ? "Finding Omni…"
                : preview
                  ? "Use certificate and continue"
                  : "Continue"}
            </Button>
          </ButtonGroup>
        </>
      )}
      {step === 2 && settings.profile !== "lan" && (
        <>
          <h3 className={documentClass("h3")}>Connect {provider}</h3>
          <p className={documentClass("p")}>
            {settings.profile === "cloudflare"
              ? "Sign in to Cloudflare, choose the domain you want to use, then return here. We’ll detect your approved domain, create the tunnel and addresses, and check Companion HTTPS. Your domain must already be managed by Cloudflare."
              : "Sign in to Tailscale and approve this Companion device. We’ll configure private HTTPS access for you."}
          </p>
          {(!connection.data?.available || !providerIncluded) && (
            <div role="status">
              <p className={documentClass("p")}>
                {connection.data && !providerIncluded
                  ? `${provider} is not included in this image. Use the default Companion image or the ${provider} variant to enable it.`
                  : connection.data?.bundled
                    ? "Preparing the built-in connection service…"
                    : "Cloud connections are included in the Companion Docker image. Update Companion to enable them."}
              </p>
              <Button
                variant="secondary"
                isDisabled={connection.isFetching}
                onPress={() => {
                  void connection.refetch();
                }}
              >
                Try again
              </Button>
            </div>
          )}
          {connection.error && (
            <p className={documentClass("p")} role="alert">
              Could not check the connection service. Try again.
            </p>
          )}
          {settings.profile === "cloudflare" && (
            <Disclosure styles={style({ marginY: 24 })}>
              <DisclosureTitle>Advanced settings</DisclosureTitle>
              <DisclosurePanel>
                <TextField
                  label="Cloudflare domain override (optional)"
                  value={domain}
                  onChange={(value) => {
                    setDomain(value);
                    setAuthorized(false);
                  }}
                  placeholder="example.com"
                  description="Normally detected from Cloudflare. Only enter the domain you approved if automatic detection fails. Use example.com without https:// or a port."
                  isDisabled={busy || connecting}
                  styles={style({ width: "full", marginY: 12 })}
                />
              </DisclosurePanel>
            </Disclosure>
          )}
          {!connecting && (
            <Checkbox
              isSelected={authorized}
              onChange={setAuthorized}
              isDisabled={busy}
              styles={style({ width: "full", marginY: 12 })}
            >
              {settings.profile === "cloudflare"
                ? "Allow public access to Companion, Omni and the protected backup receiver through the domain I approve in Cloudflare."
                : "Allow my Tailscale devices to access Companion, Omni and the backup receiver."}
            </Checkbox>
          )}
          {job?.profile === settings.profile &&
            job.state === "authorizing" &&
            job.auth_url && (
              <p className={documentClass("p")}>
                <Link href={job.auth_url} target="_blank" rel="noreferrer">
                  {provider === "Cloudflare"
                    ? "Open Cloudflare sign-in ↗"
                    : "Sign in to Tailscale ↗"}
                </Link>
              </p>
            )}
          {connecting && (
            <p className={documentClass("p")} role="status">
              {job?.message
                ? job.message
                : job?.auth_url
                  ? "Approve the request in the sign-in page, then return here. We’ll continue automatically."
                  : "Preparing your connection…"}
            </p>
          )}
          {connecting && (
            <Button
              variant="secondary"
              isDisabled={busy}
              onPress={() => {
                void work(async () => {
                  if (job) appliedConnection.current = job.id;
                  startedConnection.current = "";
                  await api("/api/omni/connection", undefined, "DELETE");
                  await queryClient.invalidateQueries({
                    queryKey: ["omni-connection"],
                  });
                  onDone();
                });
              }}
            >
              Cancel sign-in
            </Button>
          )}
          {job?.profile === settings.profile &&
            ["failed", "expired"].includes(job.state) && (
              <p className={documentClass("p")} role="status">
                {job.state === "expired"
                  ? "The sign-in request expired. Try again when you’re ready."
                  : job.message ||
                    "We couldn’t finish the connection. Check the account and domain you approved, then try again."}
              </p>
            )}
          <ButtonGroup slot={null}>
            <Button
              variant="secondary"
              isDisabled={busy || connecting}
              onPress={() => {
                onDone();
              }}
            >
              Back
            </Button>
            <Button
              variant="accent"
              isDisabled={
                busy ||
                connecting ||
                !authorized ||
                !connection.data?.available ||
                !providerIncluded
              }
              onPress={() => {
                void work(async () => {
                  const result = await api<{ id: string }>(
                    "/api/omni/connection",
                    { profile: settings.profile, domain: domain.trim() },
                  );
                  startedConnection.current = result.id;
                  await queryClient.invalidateQueries({
                    queryKey: ["omni-connection"],
                  });
                });
              }}
            >
              {connecting
                ? "Connecting…"
                : settings.profile === "cloudflare"
                  ? "Continue with Cloudflare"
                  : "Connect Tailscale"}
            </Button>
          </ButtonGroup>
        </>
      )}
      {step === 5 && (
        <>
          <h3 className={documentClass("h3")}>
            {checking
              ? "Checking your connection"
              : allReady
                ? "Network checks passed"
                : "Let’s check your services"}
          </h3>
          {checking && (
            <p className={documentClass("p")} role="status">
              Checking Companion, Omni and the backup receiver…
            </p>
          )}
          {allReady ? (
            <p className={documentClass("p")}>
              Omni · {settings.omni_url}
              <br />
              Sign-in and backups · {settings.companion_url}
            </p>
          ) : (
            <>
              {checks && (
                <section aria-label="Live connection checks">
                  <ul>
                    {checks.checks.map((result) => (
                      <li key={result.service}>
                        <StatusLight
                          variant={result.ok ? "positive" : "negative"}
                        >
                          {result.service}:{" "}
                          {result.ok
                            ? result.service === "Omni"
                              ? "Reachable"
                              : "Verified"
                            : "Needs attention"}
                        </StatusLight>
                        {!result.ok && (
                          <p className={documentClass("p")}>{result.message}</p>
                        )}
                      </li>
                    ))}
                  </ul>
                  <p className={documentClass("p")}>
                    These checks run from Companion. Your first Omni backup will
                    also verify the connection from Omni.
                  </p>
                </section>
              )}
              {addresses}
            </>
          )}
          {settings.companion_url !== status?.active_issuer && (
            <Button
              variant="accent"
              onPress={() => {
                setCompanionVerified(false);

                onDone();
              }}
            >
              Select a verified Companion access method
            </Button>
          )}
          <ButtonGroup slot={null}>
            <Button
              variant="secondary"
              isDisabled={busy || connecting}
              onPress={() => {
                setStep(4);
              }}
            >
              Back
            </Button>
            <Button
              variant="secondary"
              isDisabled={busy || connecting}
              onPress={() => {
                void work(async () => {
                  await verify(settings);
                });
              }}
            >
              Check again
            </Button>
          </ButtonGroup>
          <Disclosure styles={style({ marginY: 24 })}>
            <DisclosureTitle>Advanced settings</DisclosureTitle>
            <DisclosurePanel>
              <Button
                variant="secondary"
                isDisabled={
                  busy ||
                  !allReady ||
                  settings.companion_url !== status?.active_issuer
                }
                onPress={() => {
                  void work(async () => {
                    await api("/api/omni/connection/finish", settings);
                    await queryClient.invalidateQueries({ queryKey: ["omni"] });
                    await queryClient.invalidateQueries({
                      queryKey: ["admin"],
                    });
                    await queryClient.invalidateQueries({
                      queryKey: ["omni-connection"],
                    });
                    ToastQueue.positive(
                      "Network checks passed. Finish the Omni configuration below.",
                    );
                  });
                }}
              >
                Save verified network
              </Button>
              {!source.trim() && (
                <Button
                  isDisabled={busy}
                  variant="secondary"
                  onPress={() => {
                    void work(async () => {
                      setPlan(
                        await api<Plan>("/api/omni/plan", {
                          integration: settings,
                          primary_config: "",
                        }),
                      );
                      setAccepted(false);
                    });
                  }}
                >
                  Preview overlay only
                </Button>
              )}
              <div>
                <h4>Manual addresses</h4>
                <p className={documentClass("p")}>
                  Check the address Omni already advertises. Changing it in YAML
                  requires a separate migration preview. The backup receiver
                  always uses the selected Companion address.
                </p>
                {settings.profile === "lan" && status?.mounted && (
                  <p className={documentClass("p")}>
                    <Link href="/api/omni/ca" download>
                      Download LAN trust certificate
                    </Link>
                    {" · "}
                    <Link href="/api/omni/talos-ca" download>
                      Download Talos trust configuration
                    </Link>
                  </p>
                )}
                {(
                  [
                    ["companion_url", "Companion address"],
                    ["omni_url", "Omni address"],
                  ] as const
                ).map(([name, label]) => (
                  <TextField
                    key={name}
                    type="url"
                    label={label}
                    value={settings[name]}
                    onChange={(value) => {
                      change(name, value);
                    }}
                    isDisabled={busy || connecting || name === "companion_url"}
                    styles={style({ width: "full", marginY: 12 })}
                  />
                ))}
              </div>
              {source.trim() && (
                <Button
                  type="button"
                  variant="secondary"
                  isDisabled={busy}
                  onPress={() => {
                    void work(async () => {
                      const discovered = await api<{
                        omni_url: string | null;
                      }>("/api/omni/discover", { primary_config: source });
                      if (discovered.omni_url)
                        change("omni_url", discovered.omni_url);
                      setNotice(
                        discovered.omni_url
                          ? "Omni address discovered from the imported configuration."
                          : "No advertised Omni address was found in this configuration.",
                      );
                    });
                  }}
                >
                  Discover Omni address from configuration
                </Button>
              )}
              <p className={documentClass("p")}>
                <Link
                  href="https://github.com/holblin/talos-companion/blob/main/docs/home-setup.md"
                  target="_blank"
                  rel="noreferrer"
                >
                  Home installation, certificates and migration tutorial ↗
                </Link>
              </p>
              {status?.restart_pending && (
                <p className={documentClass("p")} role="status">
                  An issuer migration is saved. Prepare HTTPS, restart
                  Companion, and open {status.integration.companion_url}. The
                  active issuer is still {status.active_issuer}.
                </p>
              )}
            </DisclosurePanel>
          </Disclosure>
          <h3 className={documentClass("h3")}>Import your current omni.yaml</h3>
          <p className={documentClass("p")}>
            Upload <code>/mnt/user/appdata/omni/omni.yaml</code> from Unraid{" "}
            (inside the container, <code>/config/omni.yaml</code>). Companion
            previews changes automatically and keeps the original in memory.
          </p>
          <FilePicker
            label="Import Omni configuration (maximum 256 KiB)"
            file={importFile}
            acceptedFileTypes={[".yaml", ".yml", ".json"]}
            isDisabled={busy}
            onChange={(file) => {
              if (!file) {
                setSource("");
                setImportFile(null);
                setPlan(null);
                setAccepted(false);
              } else
                void work(async () => {
                  setPlan(null);
                  setAccepted(false);
                  setSource("");
                  setImportFile(null);
                  if (file.size > 262144)
                    throw new Error("Configuration exceeds 256 KiB");
                  const text = await file.text();
                  if (!text.trim())
                    throw new Error("Choose a non-empty Omni configuration.");
                  setSource(text);
                  setImportFile(file);
                  setPlan(
                    await api<Plan>("/api/omni/plan", {
                      integration: settings,
                      primary_config: text,
                    }),
                  );
                });
            }}
          />
          <Disclosure>
            <DisclosureTitle>Paste YAML instead</DisclosureTitle>
            <DisclosurePanel>
              <TextArea
                label="Or paste configuration"
                isDisabled={busy}
                value={source}
                onChange={(value) => {
                  setImportFile(null);
                  setSource(value);
                  setPlan(null);
                  setAccepted(false);
                }}
                styles={style({ width: "full", marginY: 16 })}
              />
            </DisclosurePanel>
          </Disclosure>
          {!plan && source.trim() && (
            <Button
              isDisabled={busy}
              onPress={() => {
                void work(async () => {
                  setPlan(
                    await api<Plan>("/api/omni/plan", {
                      integration: settings,
                      primary_config: source,
                    }),
                  );
                  setAccepted(false);
                });
              }}
              variant="accent"
            >
              Review changes
            </Button>
          )}
          {plan?.address_conflict && (
            <div className={classes("recovery-box")}>
              <h3 className={documentClass("h3")}>Omni addresses differ</h3>
              <p>
                Your file advertises {plan.previous_address}. You checked{" "}
                {settings.omni_url}. Keep the current address unless you have
                prepared a new URL and certificate.
              </p>
              <ButtonGroup slot={null}>
                <Button
                  variant="accent"
                  isDisabled={busy}
                  onPress={() => {
                    if (!plan.previous_address) return;
                    const endpoints = {
                      ...settings,
                      omni_url: plan.previous_address,
                    };
                    setSettings(endpoints);
                    setAccepted(false);
                    setPlan(null);
                    void work(async () => {
                      await verify(endpoints);
                      setPlan(
                        await api<Plan>("/api/omni/plan", {
                          integration: endpoints,
                          primary_config: source,
                        }),
                      );
                    });
                  }}
                >
                  {"Keep and check " + (plan.previous_address ?? "")}
                </Button>
                <Button
                  variant="secondary"
                  isDisabled={busy || !allReady}
                  onPress={() => {
                    setAccepted(false);
                    void work(async () => {
                      setPlan(
                        await api<Plan>("/api/omni/plan", {
                          integration: settings,
                          primary_config: source,
                          migrate_address: true,
                        }),
                      );
                    });
                  }}
                >
                  {"Preview migration to " + settings.omni_url}
                </Button>
              </ButtonGroup>
            </div>
          )}
          {plan && !plan.address_conflict && (
            <div className={classes("recovery-box")}>
              <h3 className={documentClass("h3")}>
                {source.trim()
                  ? "Your updated omni.yaml"
                  : "Proposed overlay settings"}
              </h3>
              <ul>
                {plan.changes.some((path) => path.startsWith("auth.")) && (
                  <li>
                    Use {settings.companion_url} for OIDC sign-in
                    {plan.previous_provider &&
                    plan.previous_provider !== settings.companion_url
                      ? " in place of " + plan.previous_provider
                      : ""}
                    .
                    {plan.changes.some(
                      (path) =>
                        path === "auth.oidc.clientID" ||
                        path === "auth.oidc.clientSecret",
                    ) && " Update client credentials."}
                    {plan.changes.includes("auth.oidc.scopes") &&
                      " Update scopes."}
                    {Object.entries({
                      "auth.auth0.enabled": "Auth0",
                      "auth.saml.enabled": "SAML",
                      "auth.webauthn.enabled": "WebAuthn",
                    })
                      .filter(([path]) => plan.changes.includes(path))
                      .map(([, name]) => " Disable " + name + ".")}
                  </li>
                )}
                {plan.migrate_address && (
                  <li>
                    Advertise {settings.omni_url}
                    {plan.previous_address &&
                    plan.previous_address !== settings.omni_url
                      ? " in place of " + plan.previous_address
                      : ""}
                    . Check clients using the old address. Machine and
                    Kubernetes endpoints stay unchanged.
                  </li>
                )}
                <li>
                  {plan.changes.includes("etcdBackup.s3Enabled") &&
                    "Enable S3 backups. "}
                  {plan.changes.includes("etcdBackup.localPath") &&
                    "Stop writing local snapshots. Existing files stay in place. "}
                  Configure bucket <code>omni</code> at {settings.companion_url}{" "}
                  after restart.
                </li>
              </ul>
              <Disclosure>
                <DisclosureTitle>
                  YAML fields ({plan.changes.length})
                </DisclosureTitle>
                <DisclosurePanel>
                  <ul>
                    {plan.changes.map((path) => (
                      <li key={path}>
                        <code className={documentClass("code")}>{path}</code>
                      </li>
                    ))}
                  </ul>
                </DisclosurePanel>
              </Disclosure>
              <p className={documentClass("p")}>
                Callback:{" "}
                <code className={documentClass("code")}>{plan.callback}</code>
              </p>
              {source.trim() ? (
                <>
                  <h3 className={documentClass("h3")}>
                    Download the replacement
                  </h3>
                  <p>
                    Downloading saves the verified network and registers the
                    callback in Companion now. It leaves the running Omni
                    unchanged. Check that your Companion email matches an Omni
                    administrator and save the old callback for rollback.
                  </p>
                </>
              ) : (
                <p className={documentClass("p")}>{plan.note}</p>
              )}
              <p className={documentClass("p", classes("hint"))}>
                Downloads contain credentials. Store them privately. TLS,
                storage, account UUID, initial administrator roles and EULA
                acceptance are not rewritten by this repair.
              </p>
              <Checkbox
                isSelected={accepted}
                onChange={(value) => {
                  setAccepted(value);
                }}
                styles={style({ width: "full", marginY: 12 })}
              >
                {" "}
                I have a recovery copy and approve the callback, sign-in and
                backup changes shown above.
              </Checkbox>
              {reviewed && (
                <OmniHostApply
                  key={reviewed.revision}
                  request={reviewed}
                  disabled={
                    !accepted ||
                    busy ||
                    !allReady ||
                    settings.companion_url !== status?.active_issuer
                  }
                  onDownload={() => {
                    void work(async () => {
                      await api("/api/omni/connection/finish", settings);
                      await downloadOmni("/api/omni/existing/config", reviewed);
                      await completeReview(
                        "Replacement downloaded. Replace the file and restart Omni.",
                      );
                    });
                  }}
                  onApplied={() => {
                    void work(() =>
                      completeReview(
                        "Omni API health verified. Confirm the new sign-in and test an S3 backup.",
                      ),
                    );
                  }}
                />
              )}
              <Disclosure styles={style({ marginY: 12 })}>
                <DisclosureTitle>
                  Advanced options and manual downloads
                </DisclosureTitle>
                <DisclosurePanel>
                  <p>
                    Only use the overlay with an installation configured to load
                    it. For a manual S3 update after restart, run{" "}
                    <code>omnictl apply -f companion-s3.yaml</code> in an
                    authenticated terminal.
                  </p>
                  <Button
                    isDisabled={busy}
                    onPress={() => {
                      download("companion-overlay.yaml", plan.overlay);
                    }}
                    type="button"
                    variant="secondary"
                  >
                    Download Omni overlay
                  </Button>{" "}
                  <Button
                    isDisabled={busy}
                    onPress={() => {
                      download("companion-s3.yaml", plan.s3_resource);
                    }}
                    type="button"
                    variant="secondary"
                  >
                    Download S3 resource
                  </Button>
                  <ButtonGroup slot={null}>
                    {" "}
                    <Button
                      variant="accent"
                      isDisabled={
                        busy ||
                        !accepted ||
                        !allReady ||
                        status?.active_issuer !== settings.companion_url
                      }
                      onPress={() => {
                        void work(async () => {
                          await api("/api/oidc", {
                            redirect_uri: plan.callback,
                          });
                          await queryClient.invalidateQueries({
                            queryKey: ["admin"],
                          });
                          ToastQueue.positive(
                            "Omni callback registered. Apply the downloaded configuration in Omni, then test sign-in and a backup.",
                          );
                        });
                      }}
                    >
                      Register Omni callback
                    </Button>
                    <Button
                      isDisabled={
                        busy ||
                        !accepted ||
                        plan.migrate_address ||
                        !plan.mounted ||
                        !checks?.checks.every((result) => result.ok)
                      }
                      onPress={() => {
                        void work(async () => {
                          await api("/api/omni/apply", {
                            integration: settings,
                            primary_config: source,
                            revision: plan.revision,
                          });
                          await queryClient.invalidateQueries({
                            queryKey: ["admin"],
                          });
                          setPlan(null);
                          onExport?.();
                          await queryClient.invalidateQueries({
                            queryKey: ["omni"],
                          });
                          setNotice(
                            "Overlay saved. Restart Omni after activating it and apply the downloaded S3 resource. Companion’s HTTPS identity provider is already active.",
                          );
                        });
                      }}
                      type="button"
                      variant="accent"
                    >
                      Apply managed Omni configuration
                    </Button>
                  </ButtonGroup>
                </DisclosurePanel>
              </Disclosure>
            </div>
          )}

          <Disclosure styles={style({ marginY: 24 })}>
            <DisclosureTitle>Connection details</DisclosureTitle>
            <DisclosurePanel>{job?.message}</DisclosurePanel>
          </Disclosure>
        </>
      )}
      {notice && (
        <p className={documentClass("p")} role="status">
          {notice}
        </p>
      )}
    </Container>
  );
}
