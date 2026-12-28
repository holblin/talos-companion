import { useState } from "react";
import { Button } from "@react-spectrum/s2/Button";
import { TextField } from "@react-spectrum/s2/TextField";
import { style } from "@react-spectrum/s2/style" with { type: "macro" };
import { documentClass } from "../../components/layout";
import QueryNotice from "../../components/QueryNotice";
import { api } from "../../shell/api";
import { useTask } from "../../shell/useTask";
import { destinations, useEvidence, when } from "../RecoveryEvidence";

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

function size(bytes: number) {
  return bytes < 1000
    ? String(bytes) + " B"
    : bytes < 1000000
      ? (bytes / 1000).toFixed(1) + " KB"
      : (bytes / 1000000).toFixed(2) + " MB";
}

export default function OmniSnapshots() {
  const query = useEvidence();
  const report = query.data;
  if (!report || query.error)
    return <QueryNotice label="Omni snapshots" query={query} />;
  const files = report.inventory;
  if (!files) return <p>Snapshot inventory unavailable.</p>;
  const groups = new Map<string, typeof files>();
  for (const file of files) {
    const group = groups.get(file.cluster);
    if (group) group.push(file);
    else groups.set(file.cluster, [file]);
  }
  return (
    <div className={stack}>
      <p className={documentClass("p")}>
        {files.length
          ? "Received from Omni. Archive status checks the latest successful recovery file per destination. Older files may lack an inventory."
          : "No Omni snapshots received yet. Trigger an etcd backup in Omni to see it here."}
      </p>
      {[...groups].map(([id, items]) => (
        <section key={id} className={stack}>
          <ClusterName
            id={id}
            name={report.evidence.names?.[id] ?? ""}
            refresh={query.refetch}
          />
          {items.map((file) => (
            <article
              key={file.name}
              className={style({
                borderTopWidth: 1,
                borderTopStyle: "solid",
                borderTopColor: "gray-300",
                paddingTop: 12,
                display: "flex",
                flexDirection: "column",
                gap: 8,
              })}
            >
              <div className={line}>
                <strong title={String(file.bytes) + " bytes"}>
                  {size(file.bytes)}
                </strong>
                <time dateTime={new Date(file.time * 1000).toISOString()}>
                  {when(file.time)}
                </time>
              </div>
              <code>
                /data/receiver/omni/{id}/{file.name}
              </code>
              <div>
                {file.copies.length
                  ? "Included in " +
                    file.copies
                      .map(
                        (key) =>
                          (destinations[key] ?? key) +
                          " (" +
                          (report.evidence.outcomes[key]?.completed?.name ??
                            "") +
                          ")",
                      )
                      .join(", ")
                  : "No confirmed archive copy"}
              </div>
            </article>
          ))}
        </section>
      ))}
      <Button
        variant="secondary"
        isPending={query.isFetching}
        onPress={() => void query.refetch()}
      >
        Refresh snapshots
      </Button>
    </div>
  );
}
