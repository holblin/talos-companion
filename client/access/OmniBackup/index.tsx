import { useState } from "react";
import { Button } from "@react-spectrum/s2/Button";
import { Checkbox } from "@react-spectrum/s2/Checkbox";
import { TextField } from "@react-spectrum/s2/TextField";
import { style } from "@react-spectrum/s2/style" with { type: "macro" };
import { documentClass } from "../../components/layout";
import { api, ApiError } from "../../shell/api";

import { when, type Review } from "../../backups/RecoveryEvidence";

export default function OmniBackup({
  review,
  refresh,
}: {
  review: Review;
  refresh: () => Promise<unknown>;
}) {
  const [key, setKey] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [applied, setApplied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function apply() {
    if (busy || !confirmed || !key.trim()) return;
    setBusy(true);
    setError("");
    const body = {
      id: review.id,
      issuer: review.issuer,
      target: review.api_origin,
      key: key.trim(),
      confirmed,
    };
    setKey("");
    setConfirmed(false);
    try {
      await api("/api/omni/backup", body);
      setApplied(true);
      await refresh();
    } catch (e) {
      setError(
        e instanceof ApiError
          ? e.message
          : "Connection lost. Check Omni’s S3 settings before retrying.",
      );
    } finally {
      setBusy(false);
    }
  }
  const ready = review.reachable && review.login;
  return (
    <>
      <h3 className={documentClass("h3")}>
        {review.mode === "existing" ? "5. " : ""}Configure Omni backups
      </h3>
      <p>
        Omni API · {review.api_origin}
        <br />
        Backup receiver · {review.issuer} · bucket <code>omni</code>
      </p>
      {applied || review.backup_applied ? (
        <p role="status">
          Omni accepted the S3 settings
          {review.backup_applied ? " · " + when(review.backup_applied) : ""}.
          Delete the temporary account and verify a fresh snapshot below.
        </p>
      ) : !ready ? (
        <p>
          Check reachability and confirm a successful Companion sign-in above to
          enable the update.
        </p>
      ) : (
        <>
          <p>
            Save the previous S3 settings for rollback. In Omni, create a
            short-lived Admin service account, or use an authenticated terminal:
          </p>
          <code className={documentClass("code")}>
            omnictl serviceaccount create companion-backup -r Admin -t 1h
          </code>
          <p>
            Paste only the value of OMNI_SERVICE_ACCOUNT_KEY. Companion uses the
            key for this request and does not save it. Remove the temporary
            account afterward.
          </p>
          <TextField
            label="Temporary Omni service account key"
            type="password"
            autoComplete="off"
            isDisabled={busy}
            value={key}
            onChange={setKey}
            styles={style({ width: "full" })}
          />
          <Checkbox
            isSelected={confirmed}
            isDisabled={busy}
            onChange={setConfirmed}
          >
            I verified the Omni API address and approve replacing its S3
            destination and credentials.
          </Checkbox>
          <Button
            variant="accent"
            isDisabled={busy || !key.trim() || !confirmed}
            onPress={() => {
              void apply();
            }}
          >
            {busy ? "Updating Omni…" : "Apply backup settings"}
          </Button>
          {error && <p role="alert">{error}</p>}
        </>
      )}
    </>
  );
}
