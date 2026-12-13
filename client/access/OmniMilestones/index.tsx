import { useState } from "react";
import { Button } from "@react-spectrum/s2/Button";
import { Checkbox } from "@react-spectrum/s2/Checkbox";
import { style } from "@react-spectrum/s2/style" with { type: "macro" };
import Panel from "../../components/Panel";
import Field from "../../components/Field";
import { documentClass } from "../../components/layout";
import QueryNotice from "../../components/QueryNotice";
import { api } from "../../shell/api";
import { useTask } from "../../shell/useTask";
import { useEvidence, when, type Review } from "../../backups/RecoveryEvidence";

function Steps({
  review,
  refresh,
}: {
  review: Review;
  refresh: () => Promise<unknown>;
}) {
  const [cluster, setCluster] = useState(review.expected ?? "");
  const { work, busy, error } = useTask();
  const upload = review.expected ? review.uploads[review.expected] : undefined;
  const confirm = (
    step: "login" | "retrieved" | "rehearsal",
    label: string,
  ) => (
    <Checkbox
      isSelected={!!review[step]}
      isDisabled={busy}
      onChange={(done) => {
        save({ action: "confirm", step, done });
      }}
    >
      {label}
      {review[step] ? ` · ${when(review[step])}` : ""}
    </Checkbox>
  );
  function save(change: Record<string, unknown>) {
    void work(async () => {
      await api("/api/recovery/evidence", { ...change, id: review.id });
      await refresh();
    });
  }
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
      <p className={documentClass("p")}>
        Companion observed ·{" "}
        {review.mode === "new"
          ? "New configuration generated"
          : "Existing configuration reviewed and exported or applied"}{" "}
        {when(review.generated_at)} for {review.origin}.
      </p>
      <p className={documentClass("p")}>
        {review.mode === "new"
          ? "Prepare TLS and encryption keys, review the license and start Omni with the generated configuration."
          : "Preserve your original database and keys. Install the reviewed changes and restart the existing instance."}
      </p>
      <Button
        variant="secondary"
        isDisabled={busy}
        onPress={() => {
          save({ action: "check" });
        }}
      >
        Check Omni reachability
      </Button>
      <p role="status" className={documentClass("p")}>
        Companion observed ·{" "}
        {review.reachable === null
          ? "Reachability not checked"
          : `${review.reachable ? "Reachable" : "Unreachable"} from Companion · ${when(review.checked_at)}`}
      </p>
      {confirm(
        "login",
        "Owner confirmed · I signed in to Omni with my Companion account",
      )}
      <h3 className={documentClass("h3")}>Verify an upload from Omni</h3>
      <p className={documentClass("p")}>
        Apply the S3 destination resource in Omni, enable backups for the
        cluster and trigger a fresh snapshot. A bucket check alone cannot
        complete this step.
      </p>
      <Field
        label="Expected cluster UUID"
        value={cluster}
        onChange={setCluster}
        compact
      />
      <Button
        variant="secondary"
        isDisabled={busy || !cluster.trim() || cluster === review.expected}
        onPress={() => {
          save({ action: "expect", cluster });
        }}
      >
        Track cluster
      </Button>
      <p role="status" className={documentClass("p")}>
        Companion observed ·{" "}
        {review.expected
          ? `${review.expected} · ${upload ? `Signed snapshot received ${when(upload)}` : "Waiting for a signed snapshot since configuration"}`
          : "Choose the cluster to check its first upload."}
      </p>
      <p className={documentClass("p")}>
        In Backups, export a recovery file, retrieve it independently and
        compare the encrypted bytes. Rehearse a restore on an isolated host.
      </p>
      {confirm(
        "retrieved",
        "Owner confirmed · I retrieved a copy without using the original host",
      )}
      {confirm(
        "rehearsal",
        "Owner confirmed · I restored an isolated copy and verified access",
      )}
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
export default function OmniMilestones() {
  const query = useEvidence();
  const review = query.data?.evidence.review;
  return (
    <Panel title="Omni recovery checks">
      <QueryNotice label="Milestones" query={query} />
      {query.data &&
        !query.error &&
        (review ? (
          <Steps key={review.id} review={review} refresh={query.refetch} />
        ) : (
          <p className={documentClass("p")}>
            No configuration recorded for this issuer and callback. Generate a
            new configuration or review and export the existing one to start
            checks.
          </p>
        ))}
      <Button
        variant="secondary"
        styles={style({ marginTop: 16 })}
        isPending={query.isFetching}
        onPress={() => void query.refetch()}
      >
        Refresh milestones
      </Button>
    </Panel>
  );
}
