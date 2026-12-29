import BackupTable from "../BackupTable";
import type { Backup } from "../backupPresentation";
import { useState } from "react";
import { Button } from "@react-spectrum/s2/Button";
import { TextField } from "@react-spectrum/s2/TextField";
import { style } from "@react-spectrum/s2/style" with { type: "macro" };
import { documentClass } from "../../components/layout";
import QueryNotice from "../../components/QueryNotice";
import { api } from "../../shell/api";
import { useTask } from "../../shell/useTask";
import { destinations, useEvidence } from "../RecoveryEvidence";

const line = style({
  display: "flex",
  flexWrap: "wrap",
  gap: 12,
  alignItems: "center",
});
const stack = style({
  display: "flex",
  flexDirection: "column",
  gap: 12,
  overflowWrap: "anywhere",
  alignItems: "start",
});

function ClusterName({
  id,
  name,
  refresh,
}: {
  id: string;
  name: string;
  refresh: () => Promise<unknown>;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const { work, busy, error } = useTask();
  return (
    <div className={line}>
      <strong>{name || "Unnamed cluster"}</strong>
      <code>{id}</code>
      {draft === null ? (
        <Button
          variant="secondary"
          size="S"
          onPress={() => {
            setDraft(name);
          }}
        >
          {name ? "Edit name" : "Add cluster name"}
        </Button>
      ) : (
        <>
          <TextField
            label="Cluster name"
            value={draft}
            onChange={setDraft}
            maxLength={128}
            isDisabled={busy}
          />
          <Button
            variant="primary"
            isPending={busy}
            onPress={() =>
              void work(async () => {
                await api("/api/recovery/evidence", {
                  action: "name",
                  cluster: id,
                  name: draft.trim(),
                });
                await refresh();
                setDraft(null);
              })
            }
          >
            Save name
          </Button>
          <Button
            variant="secondary"
            isDisabled={busy}
            onPress={() => {
              setDraft(null);
            }}
          >
            Cancel
          </Button>
          {error && <p role="alert">{error}</p>}
        </>
      )}
    </div>
  );
}

export default function OmniSnapshots({ backups }: { backups: Backup[] }) {
  const query = useEvidence();
  const report = query.data;
  const files = report?.inventory;
  const names = report?.evidence.names ?? {};
  return (
    <div className={stack}>
      <QueryNotice label="Omni snapshots" query={query} />
      {report && !files && <p>Snapshot inventory unavailable.</p>}
      {files?.length === 0 && !backups.length && !query.error && (
        <>
          <h3 className={documentClass("h3")}>
            Your first backup starts here.
          </h3>
          <p className={documentClass("p")}>
            Create a recovery archive here or trigger an etcd backup in Omni.
          </p>
        </>
      )}
      <BackupTable
        backups={backups}
        snapshots={files ?? []}
        names={names}
        archiveDetails={(name) => {
          const entry = report?.evidence.history?.[name];
          if (!entry)
            return <span>Contents unavailable for this archive.</span>;
          return (
            <>
              <span>Companion identity, settings and recovery material</span>
              {entry.host && <span>Omni host capture</span>}
              {entry.copied && (
                <span>
                  Copy completed at backup time ·{" "}
                  {destinations[entry.copied] ?? entry.copied}
                </span>
              )}
              <span>Cluster snapshots · {String(entry.snapshots.length)}</span>
              {entry.snapshots.map((key) => (
                <code key={key}>{key}</code>
              ))}
            </>
          );
        }}
        snapshotDetails={(file) => (
          <>
            <ClusterName
              id={file.cluster}
              name={names[file.cluster] ?? ""}
              refresh={query.refetch}
            />
            <div>
              {file.copies.length
                ? "Included in " +
                  file.copies
                    .map((key) => {
                      const archive =
                        report?.evidence.outcomes[key]?.completed?.name;
                      return (
                        (destinations[key] ?? key) +
                        (archive ? " (" + archive + ")" : "")
                      );
                    })
                    .join(", ")
                : "No confirmed archive copy"}
            </div>
            <p className={documentClass("p")}>
              Only the latest successful archive per destination is checked.
              Older archives may lack an inventory.
            </p>
          </>
        )}
      />
      {!query.error && (
        <Button
          variant="secondary"
          isPending={query.isFetching}
          onPress={() => void query.refetch()}
        >
          Refresh snapshots
        </Button>
      )}
    </div>
  );
}
