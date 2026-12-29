import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@react-spectrum/s2/Button";
import { NumberField } from "@react-spectrum/s2/NumberField";
import {
  Disclosure,
  DisclosurePanel,
  DisclosureTitle,
} from "@react-spectrum/s2/Disclosure";
import { style } from "@react-spectrum/s2/style" with { type: "macro" };
import FilePicker from "../../components/FilePicker";
import { documentClass, layout } from "../../components/layout";
import QueryNotice from "../../components/QueryNotice";
import { api } from "../../shell/api";
import { useTask } from "../../shell/useTask";

type Times = Record<string, number>;
type Archive = {
  name: string;
  at: number;
  snapshots: Times;
  read_at: number | null;
};
type Outcome = {
  completed_at: number | null;
  attempted_at: number;
  scheduled: boolean;
  warning: string | null;
  completed: Archive | null;
};
export type Review = {
  id: string;
  mode: "new" | "existing";
  origin: string;
  issuer: string;
  api_origin?: string;
  backup_applied?: number | null;
  generated_at: number;
  checked_at: number | null;
  reachable: boolean | null;
  expected: string | null;
  uploads: Times;
  login: number | null;
  retrieved: number | null;
  rehearsal: number | null;
};
export type Report = {
  now: number;
  local_present: boolean;
  inventory?: {
    cluster: string;
    name: string;
    time: number;
    bytes: number;
    copies: string[];
  }[];
  snapshots: Times;
  evidence: {
    names?: Record<string, string>;
    history?: Record<
      string,
      { host: boolean; snapshots: string[]; copied: string | null }
    >;
    received: Times;
    outcomes: Record<string, Outcome>;
    max_age_hours: number;
    review: Review | null;
  };
};
export const evidenceKey = ["admin", "recovery-evidence"] as const;
export function useEvidence(watchReceipt = false) {
  return useQuery({
    queryKey: evidenceKey,
    queryFn: () => api<Report>("/api/recovery/evidence"),
    refetchInterval: (query) => {
      const review = query.state.data?.evidence.review;
      return watchReceipt &&
        review?.expected &&
        !review.uploads[review.expected]
        ? 5000
        : 60000;
    },
    staleTime: 0,
  });
}
export function when(time: number | null | undefined) {
  return time ? new Date(time * 1000).toLocaleString() : "No record";
}
export const destinations: Record<string, string> = {
  local: "Local archive",
  drive: "Google Drive",
  network: "Network share",
  mounted: "Mounted directory",
};
function CopyCheck({
  destination,
  file,
  refresh,
}: {
  destination: string;
  file: Archive;
  refresh: () => Promise<unknown>;
}) {
  const [copy, setCopy] = useState<File | null>(null);
  const { busy, error, work } = useTask();
  return (
    <Disclosure>
      <DisclosureTitle>
        Compare retrieved file · {destinations[destination]}
      </DisclosureTitle>
      <DisclosurePanel>
        <div className={layout.disclosureContent}>
          <p className={documentClass("p")}>
            Retrieve {file.name} from storage first. Companion compares the
            encrypted bytes by SHA-256. A match does not prove where the file
            came from or whether it decrypts.
          </p>
          <FilePicker
            label="Select retrieved archive"
            file={copy}
            onChange={setCopy}
            isDisabled={busy}
            acceptedFileTypes={[".tcb"]}
          />
          <Button
            variant="secondary"
            isDisabled={!copy || busy}
            isPending={busy}
            onPress={() => {
              if (copy)
                void work(async () => {
                  const body = new FormData();
                  body.append(destination, copy);
                  await api("/api/recovery/readback", body);
                  setCopy(null);
                  await refresh();
                });
            }}
          >
            Compare file
          </Button>
          {error && <p role="alert">{error}</p>}
        </div>
      </DisclosurePanel>
    </Disclosure>
  );
}

export function clusterIds(report: Report) {
  const { outcomes, received, review } = report.evidence;
  return [
    ...new Set([
      ...Object.keys(report.snapshots),
      ...Object.keys(received),
      ...Object.values(outcomes).flatMap((o) =>
        Object.keys(o.completed?.snapshots ?? {}),
      ),
      ...(review?.expected ? [review.expected] : []),
    ]),
  ].sort();
}
function freshness(report: Report, time: number | undefined) {
  if (!time) return "Missing";
  return report.now - time > report.evidence.max_age_hours * 3600
    ? "Stale"
    : "Within limit";
}

export default function RecoveryEvidence({
  summary = false,
  destination,
}: {
  summary?: boolean;
  destination: string;
}) {
  const query = useEvidence();
  const { work, busy, error } = useTask();
  const [hours, setHours] = useState<number | null>(null);
  const report = query.data;
  if (!report || query.error)
    return <QueryNotice label="Recovery checks" query={query} />;
  const { received, outcomes, max_age_hours: limit } = report.evidence;
  const ids = clusterIds(report);
  const targets = [
    ...new Set(["local", ...Object.keys(outcomes), destination]),
  ];
  const overdue = ids.filter(
    (id) => freshness(report, report.snapshots[id]) !== "Within limit",
  );
  const warnings = targets.map((key) => {
    const result = outcomes[key];
    return result?.warning ? (
      <p role="alert" key={key} className={documentClass("p")}>
        {destinations[key]} · {result.scheduled ? "Scheduled" : "Manual"}{" "}
        attempt {when(result.attempted_at)}. {result.warning}
      </p>
    ) : null;
  });
  if (summary)
    return (
      <>
        {warnings}
        {outcomes["local"]?.completed && !report.local_present && (
          <p role="alert" className={documentClass("p")}>
            Recorded archive is missing from local storage.
          </p>
        )}
        <p className={documentClass("p")}>
          {ids.length
            ? `${String(overdue.length)} of ${String(ids.length)} clusters have missing or stale snapshots (limit ${String(limit)} hours).`
            : "No recognized cluster snapshots yet."}
        </p>
        {targets.some((key) =>
          ids.some(
            (id) =>
              freshness(report, outcomes[key]?.completed?.snapshots[id]) !==
              "Within limit",
          ),
        ) && (
          <p className={documentClass("p")}>
            Review missing or stale archive contents in Backups.
          </p>
        )}
      </>
    );
  return (
    <div
      className={style({
        display: "flex",
        flexDirection: "column",
        gap: 12,
        alignItems: "start",
        overflowWrap: "anywhere",
      })}
    >
      {warnings}
      <p className={documentClass("p")}>
        Snapshot dates come from Omni object names. Receipt times reflect
        successful signed uploads seen here. The age limit applies to the
        snapshot inside each copy.
      </p>
      <div
        className={style({
          display: "flex",
          flexWrap: "wrap",
          gap: 8,
          alignItems: "end",
        })}
      >
        <NumberField
          label="Maximum snapshot age (hours)"
          minValue={1}
          maxValue={8760}
          step={1}
          isWheelDisabled
          value={hours ?? limit}
          onChange={setHours}
        />
        <Button
          variant="secondary"
          isDisabled={
            busy ||
            hours === null ||
            hours === limit ||
            !Number.isInteger(hours)
          }
          onPress={() =>
            void work(async () => {
              await api("/api/recovery/evidence", {
                action: "threshold",
                hours,
              });
              await query.refetch();
              setHours(null);
            })
          }
        >
          Save age limit
        </Button>
        <Button
          variant="secondary"
          isPending={query.isFetching}
          onPress={() => void query.refetch()}
        >
          Refresh evidence
        </Button>
      </div>
      {error && <p role="alert">{error}</p>}
      {ids.length === 0 && (
        <p className={documentClass("p")}>
          No recognized snapshot. Enable per-cluster backups in Omni and trigger
          a backup there.
        </p>
      )}
      {ids.map((id) => (
        <section key={id}>
          <h3 className={documentClass("h3")}>{id}</h3>
          <p className={documentClass("p")}>
            {freshness(report, report.snapshots[id])} · Latest snapshot{" "}
            {when(report.snapshots[id])} · Last signed receipt{" "}
            {when(received[id])}
          </p>
          {targets.map((key) => {
            const snapshot = outcomes[key]?.completed?.snapshots[id];
            return (
              <p key={key} className={documentClass("p")}>
                {destinations[key]} ·{" "}
                {key === "local" && !report.local_present
                  ? "Missing"
                  : freshness(report, snapshot)}{" "}
                · Snapshot {when(snapshot)}
              </p>
            );
          })}
        </section>
      ))}
      <h3 className={documentClass("h3")}>Last completed copies</h3>
      {targets.map((key) => {
        const result = outcomes[key],
          file = result?.completed;
        return (
          <section key={key}>
            <strong>{destinations[key]}</strong>
            <p className={documentClass("p")}>
              {file
                ? `${when(key === "local" ? file.at : result.completed_at)} · ${file.name}`
                : "No completed copy recorded"}
            </p>
            {file && (
              <>
                {key === "local" && !report.local_present && (
                  <p role="alert">
                    Recorded archive is missing from local storage.
                  </p>
                )}
                <p role="status" className={documentClass("p")}>
                  {file.read_at
                    ? `Retrieved bytes matched ${when(file.read_at)}`
                    : "No matching readback recorded"}
                </p>
                <CopyCheck
                  destination={key}
                  key={file.name}
                  file={file}
                  refresh={query.refetch}
                />
              </>
            )}
          </section>
        );
      })}
    </div>
  );
}
