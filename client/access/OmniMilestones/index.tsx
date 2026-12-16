import OmniBackup from "../OmniBackup";
import { useRef, useEffect, useState } from "react";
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
  backupKeys,
  review,
  refresh,
}: {
  review: Review;
  backupKeys?: React.ReactNode;
  refresh: () => Promise<unknown>;
}) {
  const [cluster, setCluster] = useState(review.expected ?? "");
  const { work, busy, error } = useTask();
  const controller = useRef<AbortController | null>(null);
  useEffect(() => () => controller.current?.abort(), []);
  const [waiting, setWaiting] = useState(false);
  async function waitForOmni() {
    const token = new AbortController();
    controller.current = token;
    setWaiting(true);
    try {
      for (let attempt = 0; attempt < 12 && !token.signal.aborted; attempt++) {
        const result = await api<{ reachable: boolean }>(
          "/api/recovery/evidence",
          { action: "check", id: review.id },
        );
        token.signal.throwIfAborted();
        await refresh();
        if (result.reachable || attempt === 11) return;
        await new Promise((resolve) => setTimeout(resolve, 5000));
      }
    } finally {
      setWaiting(false);
    }
  }
  const upload = review.expected ? review.uploads[review.expected] : undefined;
  const confirm = (
    step: "login" | "retrieved" | "rehearsal",
    label: string,
  ) => (
    <Checkbox
      isSelected={!!review[step]}
      isDisabled={busy}
      onChange={(done) => {
        if (step === "login" && done && !review.reachable) {
          void work(async () => {
            await api("/api/recovery/evidence", {
              action: "confirm",
              step,
              done,
              id: review.id,
            });
            await waitForOmni();
          });
        } else save({ action: "confirm", step, done });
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
      {review.mode === "existing" && !review.login && (
        <>
          <h3 className={documentClass("h3")}>
            Replace the file and restart Omni
          </h3>
          <ol>
            <li>
              In Unraid → Docker, stop only Omni. Keep Dex running for rollback.
            </li>
            <li>
              In <code>/mnt/user/appdata/omni</code>, rename the original{" "}
              <code>omni.yaml</code> to a unique backup name. Install the
              reviewed file as <code>omni.yaml</code> with private permissions
              readable by Omni.
            </li>
            <li>
              Start Omni and sign in at {review.origin} in a private window with
              your Companion account.
            </li>
          </ol>
          <p>
            If sign-in fails, stop Omni, restore the original file and previous
            Companion callback, then start Omni again. This does not revert a
            separate S3 update.
          </p>
        </>
      )}
      {!review.login && (
        <p className={documentClass("p")}>
          {review.mode === "new"
            ? "Prepare TLS and encryption keys, review the license and start Omni with the generated configuration."
            : "Confirm your sign-in below to check reachability automatically."}
        </p>
      )}
      {(!review.reachable || waiting) && (
        <Button
          variant="secondary"
          isDisabled={busy}
          onPress={() => {
            void work(waitForOmni);
          }}
        >
          {waiting ? "Waiting for Omni…" : "Check Omni reachability"}
        </Button>
      )}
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
      {review.api_origin && !!review.login && review.reachable && !upload && (
        <OmniBackup backupKeys={backupKeys} review={review} refresh={refresh} />
      )}
      {(review.expected || (review.login && review.reachable)) && (
        <>
          <h3 className={documentClass("h3")}>Verify an upload from Omni</h3>
          <p className={documentClass("p")}>
            After configuring the destination, enable backups for the cluster
            and trigger a fresh snapshot. A bucket check alone cannot complete
            this step.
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
              : "Enter the cluster UUID. Receipt updates automatically."}
          </p>
        </>
      )}
      {upload && (
        <>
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
        </>
      )}
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
export default function OmniMilestones({
  backupKeys,
}: { backupKeys?: React.ReactNode } = {}) {
  const query = useEvidence(true);
  const review = query.data?.evidence.review;
  return (
    <Panel title="Omni recovery checks">
      <QueryNotice label="Milestones" query={query} />
      {query.data &&
        !query.error &&
        (review ? (
          <Steps
            backupKeys={backupKeys}
            key={review.id}
            review={review}
            refresh={query.refetch}
          />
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
