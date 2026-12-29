import { scheduleFrequency } from "../backupPresentation";
import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@react-spectrum/s2/Button";
import { Checkbox } from "@react-spectrum/s2/Checkbox";
import { TextField } from "@react-spectrum/s2/TextField";
import { style } from "@react-spectrum/s2/style" with { type: "macro" };
import { api } from "../../shell/api";
import { useTask } from "../../shell/useTask";
import { destinations, when } from "../RecoveryEvidence";
import { documentClass } from "../../components/layout";
import QueryNotice from "../../components/QueryNotice";

type Plan = {
  target: string;
  clusters: boolean;
  host: boolean;
  host_available: boolean;
  needs_key: boolean;
  automation?: boolean;
  shared?: boolean;
  status: null | {
    phase: string;
    running: boolean;
    at?: number;
    name?: string;
    warning?: string;
    error?: string;
    scheduled?: boolean;
  };
};
const stack = style({
  display: "flex",
  flexDirection: "column",
  gap: 12,
  alignItems: "start",
  overflowWrap: "anywhere",
});
const row = style({
  display: "flex",
  alignItems: "center",
  flexWrap: "wrap",
  gap: 12,
});
const queryKey = ["admin", "backup-plan"] as const;
export default function BackupPlan({
  destination,
  enabled,
  interval,
}: {
  destination: string;
  enabled: boolean;
  interval: number;
}) {
  const client = useQueryClient();
  const query = useQuery({
    queryKey,
    queryFn: () => api<Plan>("/api/backup-plan"),
    refetchInterval: (q) => (q.state.data?.status?.running ? 2000 : 30000),
    staleTime: 0,
  });
  const [edit, setEdit] = useState<null | {
    host: boolean;
    clusters: boolean;
    key: string;
    approved: boolean;
    target: string;
  }>(null);
  const { work, busy, error } = useTask();
  const plan = query.data;
  const status = plan?.status;
  const previous = useRef(false);
  useEffect(() => {
    if (previous.current && !status?.running)
      void client.invalidateQueries({ queryKey: ["admin"] });
    previous.current = !!status?.running;
  }, [client, status?.running]);
  if (query.error || !plan)
    return <QueryNotice label="Backup plan" query={query} />;
  const running = !!status?.running;
  return (
    <div className={stack}>
      <div className={row}>
        <Button
          variant="accent"
          isPending={running || busy}
          isDisabled={
            !!edit || plan.needs_key || (plan.host && !plan.host_available)
          }
          onPress={() =>
            void work(async () => {
              await api("/api/backup-run", {});
              await client.invalidateQueries({ queryKey: ["admin"] });
            })
          }
        >
          Back up now
        </Button>
        <strong>
          {enabled ? scheduleFrequency(interval) : "Manual only"} · Local
          storage
          {destination !== "local"
            ? " + " + (destinations[destination] ?? destination)
            : ""}
        </strong>
      </div>
      <p className={documentClass("p")}>
        Companion identity, configuration and recovery material ·{" "}
        {plan.clusters
          ? "Fresh snapshots of all accessible clusters"
          : "Previously received snapshots only"}{" "}
        ·{" "}
        {plan.host
          ? "Omni database and keys (brief outage each run)"
          : "Omni host capture off"}
      </p>
      <div aria-live="polite" className={stack}>
        {status && (
          <div>
            {status.scheduled ? "Scheduled run · " : ""}
            {status.phase}
            {status.name ? " · " + status.name : ""}
            {status.at ? " · " + when(status.at) : ""}
          </div>
        )}
        {status?.warning && <p role="alert">{status.warning}</p>}
        {status?.error && <p role="alert">{status.error}</p>}
        {plan.needs_key && (
          <p role="alert">
            Omni or Companion address changed. Reconnect the backup account.
          </p>
        )}
        {plan.host && !plan.host_available && (
          <p role="alert">
            Restore the capture mount or disable Omni host capture.
          </p>
        )}
        {error && <p role="alert">{error}</p>}
      </div>
      {!edit ? (
        <Button
          variant="secondary"
          isDisabled={running || busy}
          onPress={() => {
            setEdit({
              host: plan.host,
              clusters: plan.clusters,
              key: "",
              approved: false,
              target: plan.target,
            });
          }}
        >
          Choose what to back up
        </Button>
      ) : (
        <div className={stack}>
          <p className={documentClass("p")}>
            Applies to Back up now and automatic backups. Change frequency,
            destination and retention under Backup settings.
          </p>
          <Checkbox
            isSelected={edit.clusters}
            onChange={(clusters) => {
              setEdit({ ...edit, clusters, key: "" });
            }}
          >
            Request fresh etcd snapshots for all clusters
          </Checkbox>
          {edit.clusters && (
            <>
              <p className={documentClass("p")}>
                {edit.target
                  ? "Omni API · " + edit.target
                  : "Finish connecting an HTTPS Omni address first."}{" "}
                Companion waits up to five minutes for new signed uploads before
                creating the archive. Persistent volumes require separate
                backups.
              </p>
              {plan.automation ? (
                <p>
                  Uses companion-automation from Overview. Disabling fresh
                  snapshots keeps the shared account connected.
                </p>
              ) : (
                <>
                  <TextField
                    type="password"
                    autoComplete="new-password"
                    label="Omni backup service account key"
                    value={edit.key}
                    onChange={(key) => {
                      setEdit({ ...edit, key });
                    }}
                  />
                  <p className={documentClass("p")}>
                    Use a dedicated Omni account that can list clusters and
                    UUIDs and request manual etcd backups. The key stays
                    encrypted on this installation.{" "}
                    {plan.clusters && !plan.needs_key
                      ? "Leave blank to keep the current key. "
                      : ""}
                    Disabling this option removes the saved key.
                  </p>
                </>
              )}
            </>
          )}
          <Checkbox
            isSelected={edit.host}
            isDisabled={!plan.host_available && !edit.host}
            onChange={(host) => {
              setEdit({ ...edit, host, approved: false });
            }}
          >
            Capture Omni database, configuration and keys
          </Checkbox>
          {!plan.host_available && (
            <p className={documentClass("p")}>
              Requires the optional host helper and a private /omni-capture
              mount.
            </p>
          )}
          {edit.host && (
            <Checkbox
              isSelected={edit.approved}
              onChange={(approved) => {
                setEdit({ ...edit, approved });
              }}
            >
              Allow the host helper to stop and restart Omni on each manual and
              scheduled run.
            </Checkbox>
          )}
          <div className={row}>
            <Button
              variant="primary"
              isPending={busy}
              isDisabled={
                (edit.host && (!edit.approved || !plan.host_available)) ||
                (edit.clusters &&
                  (!edit.target ||
                    edit.target !== plan.target ||
                    (!plan.automation &&
                      (!plan.clusters || plan.needs_key) &&
                      !edit.key.trim())))
              }
              onPress={() =>
                void work(async () => {
                  await api("/api/backup-plan", {
                    target: edit.target,
                    host: edit.host,
                    downtime_approved: edit.approved,
                    clusters: edit.clusters,
                    key: plan.automation ? "" : edit.key,
                    ...(edit.clusters && plan.automation
                      ? { shared: true }
                      : {}),
                  });
                  setEdit(null);
                  await query.refetch();
                })
              }
            >
              Save backup plan
            </Button>
            <Button
              variant="secondary"
              isDisabled={busy}
              onPress={() => {
                setEdit(null);
              }}
            >
              Cancel
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
