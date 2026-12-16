import { useState } from "react";
import {
  Disclosure,
  DisclosureTitle,
  DisclosurePanel,
} from "@react-spectrum/s2/Disclosure";
import { Link } from "@react-spectrum/s2/Link";
import { Button } from "@react-spectrum/s2/Button";
import { Checkbox } from "@react-spectrum/s2/Checkbox";
import { TextField } from "@react-spectrum/s2/TextField";
import { style } from "@react-spectrum/s2/style" with { type: "macro" };
import { documentClass } from "../../components/layout";
import { api, ApiError } from "../../shell/api";

import { when, type Review } from "../../backups/RecoveryEvidence";

export default function OmniBackup({
  backupKeys,
  review,
  refresh,
}: {
  review: Review;
  backupKeys?: React.ReactNode;
  refresh: () => Promise<unknown>;
}) {
  const [advanced, setAdvanced] = useState(false);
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
      <h3 className={documentClass("h3")}>Configure Omni backups</h3>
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
          <Link
            href={review.origin + "/settings/backups"}
            target="_blank"
            rel="noopener noreferrer"
          >
            Open Backup Storage in Omni ↗
          </Link>
          <p>
            Keep a copy of any previous settings for rollback. Enter these
            values in Omni and choose <strong>Save</strong>. If they already
            match, go straight to verification.
          </p>
          <dl>
            <dt className={documentClass("dt")}>Endpoint</dt>
            <dd className={documentClass("dd")}>
              <code>{review.issuer}</code>
            </dd>
            <dt className={documentClass("dt")}>Bucket</dt>
            <dd className={documentClass("dd")}>
              <code>omni</code>
            </dd>
            <dt className={documentClass("dt")}>Region</dt>
            <dd className={documentClass("dd")}>
              <code>us-east-1</code>
            </dd>
          </dl>
          {backupKeys}
          <p>
            Leave <strong>Session Token</strong> empty.
          </p>
          <Disclosure
            isExpanded={advanced}
            onExpandedChange={(open) => {
              setAdvanced(open);
              if (!open) {
                setKey("");
                setConfirmed(false);
              }
            }}
          >
            <DisclosureTitle>
              Advanced · Apply with an Omni service account
            </DisclosureTitle>
            <DisclosurePanel>
              {advanced && (
                <>
                  <p>
                    Omni API · {review.api_origin}
                    <br />
                    Backup receiver · {review.issuer} · bucket <code>omni</code>
                  </p>
                  <p>
                    Save the previous S3 settings for rollback. In Omni, create
                    a short-lived Admin service account, or use an authenticated
                    terminal:
                  </p>
                  <code className={documentClass("code")}>
                    omnictl serviceaccount create companion-backup -r Admin -t
                    1h
                  </code>
                  <p>
                    Paste only the value of OMNI_SERVICE_ACCOUNT_KEY. Companion
                    uses the key for this request and does not save it. Remove
                    the temporary account afterward.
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
            </DisclosurePanel>
          </Disclosure>
        </>
      )}
    </>
  );
}
