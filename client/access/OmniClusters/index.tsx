import { Checkbox } from "@react-spectrum/s2/Checkbox";
import { useState } from "react";
import { TextField } from "@react-spectrum/s2/TextField";
import { Button } from "@react-spectrum/s2/Button";
import { StatusLight } from "@react-spectrum/s2/StatusLight";
import { style } from "@react-spectrum/s2/style" with { type: "macro" };
import { useQuery } from "@tanstack/react-query";
import Card from "../../components/Panel";
import { api } from "../../shell/api";

type ComponentVersion = {
  version: string | null;
  configured: boolean;
  state: "available" | "current" | "unknown" | "busy" | "failed";
  update: string | null;
};
type Inventory =
  | { configured: false; endpoint: string; saved: boolean; error?: string }
  | {
      configured: true;
      expires?: number | null;
      saved: boolean;
      endpoint: string;
      clusters: {
        name: string;
        talos: ComponentVersion;
        kubernetes: ComponentVersion;
      }[];
    };

function Version({ label, value }: { label: string; value: ComponentVersion }) {
  const messages = {
    available: `Update available · ${value.update ?? ""}`,
    current: "Up to date",
    unknown: "Update status unknown",
    busy: "Upgrade in progress",
    failed: "Upgrade failed",
  };
  const variants = {
    available: "informative",
    current: "positive",
    unknown: "neutral",
    busy: "notice",
    failed: "negative",
  } as const;
  return (
    <div>
      <div>
        {label} <strong>{value.version ?? "Unknown"}</strong>
        {value.configured && value.version && " (configured)"}
      </div>
      <StatusLight variant={variants[value.state]}>
        {messages[value.state]}
      </StatusLight>
    </div>
  );
}

export default function OmniClusters({ userId }: { userId: string }) {
  const [automation, setAutomation] = useState(false);
  const [key, setKey] = useState("");
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const query = useQuery({
    queryKey: ["admin", userId, "omni-clusters"],
    queryFn: () => api<Inventory>("/api/omni/clusters"),
    retry: false,
    staleTime: 60000,
  });
  const data = query.data;
  async function change(remove: boolean) {
    if (!data || busy || (!remove && !key.trim())) return;
    setBusy(true);
    setError("");
    try {
      await api(
        "/api/omni/clusters",
        remove
          ? { endpoint: "", key: "" }
          : {
              endpoint: data.endpoint,
              key: key.trim(),
              ...(automation ? { automation: true } : {}),
            },
      );
      setKey("");
      setEditing(false);
      await query.refetch();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save Omni access.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <Card title="Omni clusters">
      {query.isError ? (
        <p role="alert">{query.error.message}</p>
      ) : !data ? (
        <p role="status">Reading cluster versions…</p>
      ) : !data.configured ? (
        <>
          {data.error && <p role="alert">{data.error}</p>}
          {!data.endpoint && (
            <p>Save the Omni address in Omni configuration first.</p>
          )}
        </>
      ) : (
        <>
          <p>{data.endpoint}</p>
          {data.expires && (
            <p role="status">
              Omni Admin · companion-automation · Key expires{" "}
              {new Date(data.expires * 1000).toLocaleDateString()}.{" "}
              {data.expires * 1000 <= Date.now() + 29 * 86400000
                ? "Renewal overdue. Check the account in Omni."
                : "Automatic renewal starts 30 days before expiry."}
            </p>
          )}
          {data.clusters.length === 0 ? (
            <p>No clusters visible to this account.</p>
          ) : (
            <ul className={style({ listStyleType: "none", padding: 0 })}>
              {data.clusters.map((cluster) => (
                <li
                  key={cluster.name}
                  className={style({
                    display: "grid",
                    gridTemplateColumns: {
                      default: "1fr",
                      md: "repeat(3, minmax(0, 1fr))",
                    },
                    gap: 12,
                    paddingY: 12,
                    overflowWrap: "anywhere",
                  })}
                >
                  <strong>{cluster.name}</strong>
                  <Version label="Talos OS" value={cluster.talos} />
                  <Version label="Kubernetes" value={cluster.kubernetes} />
                </li>
              ))}
            </ul>
          )}
        </>
      )}
      {data && (!data.configured || data.saved) && (
        <>
          {data.endpoint && (!data.configured || editing) ? (
            <div className={style({ display: "grid", gap: 12 })}>
              <Checkbox
                isSelected={automation}
                isDisabled={busy}
                onChange={(value) => {
                  setAutomation(value);
                  setKey("");
                }}
              >
                Use one auto-renewing Admin account for inventory and backup
                requests
              </Checkbox>
              <p>
                In Omni at <strong>{data.endpoint}</strong>, open Settings →
                Service Accounts.{" "}
                {automation ? (
                  <strong>
                    Create a dedicated Admin named companion-automation with one
                    key. Admin access allows changes to users and clusters.
                    Companion rotates this key and revokes the previous one.
                  </strong>
                ) : (
                  "Create a Reader account for cluster versions."
                )}{" "}
                Paste only the key. Companion stores it encrypted on this
                server.
              </p>
              <TextField
                label={automation ? "Omni Admin key" : "Omni Reader key"}
                type="password"
                autoComplete="off"
                value={key}
                onChange={setKey}
                isDisabled={busy}
              />
              <Button
                variant="accent"
                isDisabled={busy || !key.trim()}
                onPress={() => {
                  void change(false);
                }}
              >
                {busy
                  ? "Checking…"
                  : automation
                    ? "Connect automation"
                    : "Connect Reader"}
              </Button>
            </div>
          ) : (
            data.configured && (
              <Button
                variant="secondary"
                onPress={() => {
                  setAutomation(!!data.expires);
                  setEditing(true);
                }}
              >
                {data.expires ? "Replace Admin key" : "Replace Reader key"}
              </Button>
            )
          )}
          {data.saved && (
            <Button
              variant="secondary"
              isDisabled={busy}
              onPress={() => {
                void change(true);
              }}
            >
              {data.configured && data.expires
                ? "Forget Admin key"
                : "Forget Reader key"}
            </Button>
          )}
          {error && <p role="alert">{error}</p>}
        </>
      )}
      {(query.isError || data?.configured || data?.saved) && (
        <Button
          variant="secondary"
          isDisabled={query.isFetching}
          onPress={() => {
            void query.refetch();
          }}
        >
          {query.isFetching ? "Refreshing…" : "Refresh clusters"}
        </Button>
      )}
    </Card>
  );
}
