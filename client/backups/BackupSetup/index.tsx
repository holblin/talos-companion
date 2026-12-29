import {
  Disclosure,
  DisclosureTitle,
  DisclosurePanel,
} from "@react-spectrum/s2/Disclosure";
import Panel from "../../components/Panel";
import { useId, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@react-spectrum/s2/Link";
import type { AccessCatalog } from "../../access/AccessPages";
import { Button, Text } from "@react-spectrum/s2/Button";
import { Form } from "@react-spectrum/s2/Form";
import { Picker, PickerItem } from "@react-spectrum/s2/Picker";
import { StatusLight } from "@react-spectrum/s2/StatusLight";
import { Dialog } from "@react-spectrum/s2/Dialog";
import { DialogContainer } from "@react-spectrum/s2/Dialog";
import { Heading } from "@react-spectrum/s2/Heading";
import { Content } from "@react-spectrum/s2/Content";
import { ButtonGroup } from "@react-spectrum/s2/ButtonGroup";
import { style } from "@react-spectrum/s2/style" with { type: "macro" };
import Input from "../../components/Field";
import { api } from "../../shell/api";
import { classes, documentClass } from "../../components/layout";
import { useTask } from "../../shell/useTask";
import ContextHelp from "../../components/ContextHelp";
import { ContextualHelp } from "@react-spectrum/s2/ContextualHelp";

type Drive = { client_id: string; folder_id: string; connected: boolean };
export type NetworkShare = {
  protocol: "nfs" | "smb";
  host: string;
  share: string;
  directory: string;
  username: string;
  uid: number;
  gid: number;
};
type DestinationInfo = {
  issuer: string;
  mounted: string | null;
  drive: Drive;
  network?: NetworkShare | null;
};

export type Retention = {
  recovery_keep_last: number;
  snapshot_keep_last: number;
  calendar?: { daily: number; weekly: number; monthly: number };
};

export function recoverySummary(retention: Retention) {
  const { calendar, recovery_keep_last: count } = retention;
  if (calendar)
    return `${String(calendar.daily)} daily, ${String(calendar.weekly)} weekly and ${String(calendar.monthly)} monthly recovery files per destination`;
  return count
    ? `newest ${String(count)} recovery files per destination`
    : "all recovery files";
}

export function RecoveryRetention({ retention }: { retention: Retention }) {
  const [calendar, setCalendar] = useState(Boolean(retention.calendar));
  const counts = retention.calendar ?? { daily: 7, weekly: 4, monthly: 12 };
  return (
    <>
      <Picker
        label="Recovery file retention"
        value={calendar ? "calendar" : "count"}
        onChange={(key) => {
          setCalendar(key === "calendar");
        }}
      >
        <PickerItem id="count">Keep the newest files</PickerItem>
        <PickerItem id="calendar">
          Keep daily, weekly and monthly files
        </PickerItem>
      </Picker>
      {calendar ? (
        <>
          <input
            type="hidden"
            name="recovery_keep_last"
            value={retention.recovery_keep_last}
          />
          <p className={documentClass("p", classes("hint"))}>
            Keep the newest file in each UTC day, Monday-based week and month
            with backups. One file can cover several periods. Set a period to 0
            to skip it. Keep at least one period.
          </p>
          {(["daily", "weekly", "monthly"] as const).map((period) => (
            <Input
              key={period}
              label={
                {
                  daily: "Days to keep",
                  weekly: "Weeks to keep",
                  monthly: "Months to keep",
                }[period]
              }
              name={period}
              type="number"
              min={0}
              max={1000000}
              step={1}
              defaultValue={counts[period]}
            />
          ))}
        </>
      ) : (
        <Input
          label="Recovery files to keep per destination"
          name="recovery_keep_last"
          type="number"
          min={0}
          max={1000000}
          step={1}
          defaultValue={retention.recovery_keep_last}
          description="Use 0 to keep all recovery files."
        />
      )}
    </>
  );
}

export function BackupFrequency({ seconds }: { seconds: number }) {
  const [frequency, setFrequency] = useState(
    [3600, 86400, 604800].includes(seconds) ? String(seconds) : "custom",
  );
  return (
    <>
      <Picker
        label="Backup frequency"
        value={frequency}
        onChange={(value) => {
          setFrequency(String(value));
        }}
      >
        <PickerItem id="3600">Every hour</PickerItem>
        <PickerItem id="86400">Every day</PickerItem>
        <PickerItem id="604800">Every week</PickerItem>
        <PickerItem id="custom">Custom interval</PickerItem>
      </Picker>
      {frequency === "custom" ? (
        <Input
          label="Backup interval (seconds)"
          name="interval_seconds"
          type="number"
          min={60}
          max={31536000}
          step={1}
          defaultValue={seconds}
        />
      ) : (
        <input type="hidden" name="interval_seconds" value={frequency} />
      )}
    </>
  );
}

export function GoogleDriveSetup({
  issuer,
  drive,
  onClose,
}: {
  issuer: string;
  drive: Drive;
  onClose: () => void;
}) {
  const formId = useId();
  const access = useQuery({
    queryKey: ["companion-access"],
    queryFn: () => api<AccessCatalog>("/api/companion/access"),
  });
  const verified =
    access.data?.accesses.filter(
      (a) =>
        a.verified_at > 0 &&
        !a.local_dns_pending &&
        a.integration.companion_url.startsWith("https://"),
    ) ?? [];
  const current = verified.find(
    (a) => a.integration.companion_url === location.origin,
  );
  const preferred =
    current ??
    verified.find((a) => a.integration.companion_url === issuer) ??
    verified.find((a) => a.integration.profile === "cloudflare") ??
    verified[0];
  const callbackOrigin = preferred?.integration.companion_url;
  const canAuthorize = !!current;
  const [editing, setEditing] = useState(!drive.client_id);
  const { busy, error, work } = useTask();
  function authorize() {
    if (!canAuthorize) return Promise.resolve();
    return work(async () => {
      const result = await api<{ url: string }>("/api/drive/connect", {});
      location.assign(result.url);
    });
  }
  return (
    <Dialog size="L" aria-label="Google Drive setup">
      <Heading slot="title">Connect Google Drive</Heading>
      <Content>
        <p className={documentClass("p")}>
          Sign in to Google to allow encrypted backups. Companion creates a
          dedicated backup folder automatically and keeps a local copy too.
        </p>
        {access.isPending ? (
          <p role="status" className={documentClass("p")}>
            Checking Companion access…
          </p>
        ) : access.error ? (
          <p role="alert" className={documentClass("p")}>
            Could not check Companion access.{" "}
            <Button
              variant="secondary"
              onPress={() => {
                void access.refetch();
              }}
            >
              Retry
            </Button>
          </p>
        ) : !preferred ? (
          <p role="alert" className={documentClass("p")}>
            Set up verified HTTPS Companion access before connecting Google
            Drive.{" "}
            <Link href="/access" onPress={onClose}>
              Set up Companion access
            </Link>
          </p>
        ) : !current ? (
          <p role="alert" className={documentClass("p")}>
            Continue through your verified HTTPS Companion address before
            connecting Google Drive. Sign in there if prompted.{" "}
            <Link
              href={
                preferred.integration.companion_url + "/backups#google-drive"
              }
            >
              Continue setup over HTTPS
            </Link>
          </p>
        ) : null}
        {error && (
          <p className={documentClass("p")} role="alert">
            {error}
          </p>
        )}
        {!editing ? (
          <>
            <p className={documentClass("p")}>
              Your Google application is saved. Continue to Google to approve
              access.
            </p>
            <ButtonGroup slot={null}>
              <Button
                variant="secondary"
                isDisabled={busy}
                onPress={() => {
                  setEditing(true);
                }}
              >
                Change Google application
              </Button>
            </ButtonGroup>
          </>
        ) : (
          <>
            <p className={documentClass("p")}>
              Step 1 of 2 · Set up your Google application once
            </p>
            <ContextHelp
              title="Google Cloud setup instructions"
              defaultExpanded
            >
              <p className={documentClass("p")}>
                This self-hosted installation needs your own Google OAuth
                application before Google can offer sign-in. Your client secret
                stays on this server.
              </p>
              <ol>
                <li>
                  Open{" "}
                  <a
                    className={documentClass("a")}
                    href="https://console.cloud.google.com/apis/library/drive.googleapis.com"
                    target="_blank"
                    rel="noreferrer"
                  >
                    Google Cloud
                  </a>
                  , choose a project, and enable the Google Drive API.
                </li>
                <li>
                  Configure the OAuth consent screen, then create an OAuth
                  client of type <b>Web application</b> in{" "}
                  <a
                    className={documentClass("a")}
                    href="https://console.cloud.google.com/apis/credentials"
                    target="_blank"
                    rel="noreferrer"
                  >
                    Credentials
                  </a>
                  .
                </li>
                <li>
                  {callbackOrigin
                    ? "Register the exact authorized redirect URI below, using your verified HTTPS Companion address."
                    : "Set up Companion access to get your HTTPS authorized redirect URI."}
                </li>
              </ol>
              {callbackOrigin && (
                <code className={documentClass("code", classes("block"))}>
                  {callbackOrigin}/oauth/google/callback
                </code>
              )}
            </ContextHelp>
            <Form
              id={formId}
              isDisabled={busy}
              onSubmit={(event) => {
                event.preventDefault();
                if (!canAuthorize) return;
                const data = Object.fromEntries(
                  new FormData(event.currentTarget),
                );
                void work(async () => {
                  await api("/api/drive", data);
                  // Keep the saved-application screen available if opening Google fails.
                  setEditing(false);
                  const result = await api<{ url: string }>(
                    "/api/drive/connect",
                    {},
                  );
                  location.assign(result.url);
                });
              }}
            >
              <Input
                compact
                label="Google client ID"
                name="client_id"
                defaultValue={drive.client_id}
              />
              <Input
                compact
                label="Google client secret"
                name="client_secret"
                type="password"
                autoComplete="off"
              />
              <Disclosure>
                <DisclosureTitle>
                  Use an existing backup folder (optional)
                </DisclosureTitle>
                <DisclosurePanel>
                  <Input
                    compact
                    label="Destination folder ID (optional)"
                    name="folder_id"
                    required={false}
                    defaultValue={drive.folder_id}
                    placeholder="Leave empty to create a dedicated folder"
                  />
                  <p className={documentClass("p")}>
                    Use a folder created by this Google application. An
                    arbitrary folder ID does not grant access.
                  </p>
                </DisclosurePanel>
              </Disclosure>
            </Form>
            <p className={documentClass("p", classes("hint"))}>
              Step 2: approve access in Google, then return here. Companion only
              requests access to files created by this application. Google
              grants in Testing mode may expire after seven days; use an
              appropriate publishing status for unattended backups.
            </p>
          </>
        )}
      </Content>
      <ButtonGroup>
        <Button variant="secondary" onPress={onClose} isDisabled={busy}>
          Close setup
        </Button>
        {editing ? (
          <Button
            type="submit"
            form={formId}
            variant="accent"
            isDisabled={busy || !canAuthorize}
          >
            {busy ? "Opening Google…" : "Save and authorize Google Drive ↗"}
          </Button>
        ) : (
          <Button
            variant="accent"
            isDisabled={busy || !canAuthorize}
            onPress={() => {
              void authorize();
            }}
          >
            {busy
              ? "Opening Google…"
              : drive.connected
                ? "Reconnect Google Drive ↗"
                : "Sign in with Google ↗"}
          </Button>
        )}
      </ButtonGroup>
    </Dialog>
  );
}

export function NetworkShareSetup({
  configured,
  refresh,
  onClose,
}: {
  configured?: NetworkShare | null | undefined;
  refresh: () => Promise<void>;
  onClose: () => void;
}) {
  const formId = useId();
  const [protocol, setProtocol] = useState(configured?.protocol ?? "smb");
  const [saved, setSaved] = useState(false);
  const { busy, error, work } = useTask();
  return (
    <Dialog size="L" aria-label="Network share setup">
      <Heading slot="title">Connect NFS / SMB</Heading>
      <Content>
        <p className={documentClass("p")}>
          Connect directly to your NAS. No host mount or Docker volume is
          needed. The check creates, reads, and removes a temporary file before
          saving this destination.
        </p>
        <Form
          id={formId}
          isDisabled={busy}
          onSubmit={(event) => {
            event.preventDefault();
            const data = Object.fromEntries(new FormData(event.currentTarget));
            setSaved(false);
            void work(async () => {
              await api("/api/backups/network", {
                protocol,
                host: data["host"],
                share: data["share"],
                directory: data["directory"],
                username: protocol === "smb" ? data["username"] : "",
                password: protocol === "smb" ? data["password"] : "",
                uid:
                  protocol === "nfs"
                    ? Number(
                        typeof data["uid"] === "string"
                          ? data["uid"].replaceAll(",", "")
                          : NaN,
                      )
                    : 99,
                gid:
                  protocol === "nfs"
                    ? Number(
                        typeof data["gid"] === "string"
                          ? data["gid"].replaceAll(",", "")
                          : NaN,
                      )
                    : 100,
              });
              setSaved(true);
              await refresh();
            });
          }}
        >
          <Picker
            label="Share protocol"
            value={protocol}
            onChange={(value) => {
              setProtocol(value === "nfs" ? "nfs" : "smb");
              setSaved(false);
            }}
          >
            <PickerItem id="smb">SMB</PickerItem>
            <PickerItem id="nfs">NFSv3</PickerItem>
          </Picker>
          <Input
            compact
            label="Server hostname or IP address"
            name="host"
            defaultValue={configured?.host ?? ""}
          />
          <Input
            compact
            key={protocol}
            label={protocol === "nfs" ? "NFS export path" : "SMB share name"}
            name="share"
            defaultValue={
              configured?.protocol === protocol ? configured.share : ""
            }
            placeholder={protocol === "nfs" ? "/exports/backups" : "Backups"}
          />
          <Input
            compact
            label="Directory within share (optional)"
            name="directory"
            required={false}
            defaultValue={configured?.directory ?? ""}
            description="Use an existing, dedicated directory for this instance. Leave the directory empty to use the share root."
          />
          {protocol === "smb" ? (
            <>
              <Input
                compact
                label="SMB username"
                name="username"
                defaultValue={configured?.username ?? ""}
              />
              <Input
                compact
                label="SMB password"
                name="password"
                type="password"
                required={!configured || configured.protocol !== "smb"}
                autoComplete="new-password"
                description={
                  configured?.protocol === "smb"
                    ? "Leave the password empty to keep it for the same server, share, and username."
                    : undefined
                }
              />
            </>
          ) : (
            <>
              <Input
                compact
                label="NFS user ID (UID)"
                name="uid"
                type="number"
                min={0}
                max={4294967295}
                step={1}
                defaultValue={configured?.uid ?? 99}
              />
              <Input
                compact
                label="NFS group ID (GID)"
                name="gid"
                type="number"
                min={0}
                max={4294967295}
                step={1}
                defaultValue={configured?.gid ?? 100}
              />
              <p className={documentClass("p")}>
                NFSv3 uses export permissions and numeric user/group IDs. Allow
                this server’s IP on your NAS, including connections from
                unprivileged ports.
              </p>
            </>
          )}
          {error && (
            <p className={documentClass("p")} role="alert">
              {error}
            </p>
          )}
          {saved && (
            <p className={documentClass("p")} role="status">
              Share access verified and destination saved. You can back up now
              or select Remote NFS / SMB for scheduled backups.
            </p>
          )}
        </Form>
      </Content>
      <ButtonGroup>
        <Button variant="secondary" onPress={onClose} isDisabled={busy}>
          Close setup
        </Button>
        <Button type="submit" form={formId} variant="accent" isDisabled={busy}>
          {busy ? "Checking share…" : "Check access and save"}
        </Button>
      </ButtonGroup>
    </Dialog>
  );
}

function LocalBackupSetup({ onClose }: { onClose: () => void }) {
  return (
    <Dialog aria-label="Local backup management">
      <Heading slot="title">Manage local storage</Heading>
      <Content>
        <p className={documentClass("p")}>
          Encrypted recovery files are stored in{" "}
          <code className={documentClass("code")}>/data/backups</code>. Map a
          persistent host directory to this path in your container configuration
          to choose where local backups are kept.
        </p>
        <p className={documentClass("p")}>
          A local copy is also kept when backing up to Google Drive or NFS /
          SMB. Review, download, and restore recovery files on the Backups page.
        </p>
        <p className={documentClass("p")}>
          Use Back up now to run your selected plan.
        </p>
      </Content>
      <ButtonGroup>
        <Button variant="secondary" onPress={onClose}>
          Close
        </Button>
      </ButtonGroup>
    </Dialog>
  );
}

export default function BackupDestinations({
  initialEditing = null,
  overview,
  refresh,
}: {
  initialEditing?: "drive" | "network" | null;
  overview: DestinationInfo;
  refresh: () => Promise<void>;
}) {
  const [editing, setEditing] = useState<"local" | "drive" | "network" | null>(
    initialEditing,
  );
  const destinations = [
    {
      id: "local",
      title: "Local storage",
      location: "/data/backups",
      status: "Ready",
      configured: true,
      help: "Encrypted recovery files are kept in the persistent data directory. Map a host folder to /data/backups to use mounted storage.",
    },
    {
      id: "drive",
      title: "Google Drive",
      location: overview.drive.folder_id || "Dedicated backup folder",
      status: overview.drive.connected ? "Connected" : "Not connected",
      configured: !!overview.drive.client_id || overview.drive.connected,
      help: "Send an encrypted copy to Google Drive. A local copy is always kept too.",
    },
    {
      id: "network",
      title: "NFS / SMB",
      location: overview.network
        ? overview.network.host + "/" + overview.network.share
        : "No share configured",
      status: overview.network
        ? "Connected via " + overview.network.protocol.toUpperCase()
        : "Not connected",
      configured: !!overview.network,
      help: "Save encrypted recovery files on your NAS or network share.",
    },
  ] as const;
  return (
    <>
      <div className={classes("three-cols")}>
        {destinations.map((destination) => (
          <Panel
            key={destination.id}

            label={destination.title}
          >
            <div
              className={style({
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 8,
              })}
            >
              <h2 className={documentClass("h2")}>{destination.title}</h2>
              <ContextualHelp>
                <Heading>About {destination.title}</Heading>
                <Content>{destination.help}</Content>
              </ContextualHelp>
            </div>
            <StatusLight
              variant={
                (
                  destination.id === "drive"
                    ? overview.drive.connected
                    : destination.configured
                )
                  ? "positive"
                  : "neutral"
              }
            >
              {destination.status}
            </StatusLight>
            <p
              className={style({
                font: "body-sm",
                color: "neutral-subdued",
                overflowWrap: "anywhere",
                marginY: 12,
              })}
            >
              {destination.location}
            </p>
            <ButtonGroup>
              <Button
                variant="secondary"
                onPress={() => {
                  setEditing(destination.id);
                }}
              >
                <Text>
                  {destination.configured ? "Manage " : "Set up "}
                  {destination.title}
                </Text>
              </Button>
            </ButtonGroup>
          </Panel>
        ))}
      </div>
      <DialogContainer
        onDismiss={() => {
          setEditing(null);
        }}
      >
        {editing === "local" ? (
          <LocalBackupSetup
            onClose={() => {
              setEditing(null);
            }}
          />
        ) : editing === "network" ? (
          <NetworkShareSetup
            configured={overview.network}
            refresh={refresh}
            onClose={() => {
              setEditing(null);
            }}
          />
        ) : editing === "drive" ? (
          <GoogleDriveSetup
            issuer={overview.issuer}
            drive={overview.drive}
            onClose={() => {
              setEditing(null);
            }}
          />
        ) : null}
      </DialogContainer>
    </>
  );
}
