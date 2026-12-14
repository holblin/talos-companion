import {
  Disclosure,
  DisclosureTitle,
  DisclosurePanel,
} from "@react-spectrum/s2/Disclosure";
import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@react-spectrum/s2/Button";
import { Checkbox } from "@react-spectrum/s2/Checkbox";
import { TextField } from "@react-spectrum/s2/TextField";
import { style } from "@react-spectrum/s2/style" with { type: "macro" };
import { api } from "../../shell/api";
import { classes, documentClass } from "../../components/layout";
import type { Integration } from "../OmniSetup";

type Review = {
  revision: string;
  provider: string | null;
  advertised: string;
  changes: string[];
};

export default function OmniApply({
  integration,
}: {
  integration: Integration;
}) {
  const cache = useQueryClient();
  const [review, setReview] = useState<Review>();
  const [confirmed, setConfirmed] = useState(false);
  const [key, setKey] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [rollback, setRollback] = useState("");
  async function run(apply: boolean) {
    if (busy || (apply && (!review || !confirmed || !key.trim()))) return;
    setBusy(true);
    setError("");
    setConfirmed(false);
    setKey("");
    try {
      if (apply && review) {
        setReview(undefined);
        const result = await api<{ rollback: string }>("/api/omni/host/apply", {
          integration,
          revision: review.revision,
          confirmed,
          key: key.trim(),
        });
        setRollback(result.rollback);
        for (const name of ["admin", "omni", "omni-connection"]) {
          void cache.invalidateQueries({ queryKey: [name] });
        }
      } else {
        setReview(await api<Review>("/api/omni/host/preview", integration));
      }
    } catch (e) {
      setReview(undefined);
      setError(
        e instanceof Error &&
          !(e instanceof SyntaxError) &&
          !(e instanceof TypeError)
          ? e.message
          : "Connection lost. Check Omni and the callback before retrying.",
      );
    } finally {
      setBusy(false);
    }
  }
  if (rollback)
    return (
      <div role="status" className={classes("recovery-box")}>
        <h4>Omni restarted and accepted the backup settings</h4>
        <p>
          Keep this session open. Test sign-in at {integration.omni_url} in a
          private window, then trigger a real backup and verify receipt in
          Companion.
        </p>
        <p>
          Previous configuration on Unraid:{" "}
          <code>/mnt/user/appdata/omni/{rollback}</code>
        </p>
      </div>
    );
  return (
    <section aria-label="Apply to Omni on Unraid">
      {!review && (
        <>
          <p className={documentClass("p")}>
            Compare the running Omni container’s configuration with Companion.
            Reviewing makes no changes.
          </p>
          <Button
            variant="accent"
            isDisabled={busy}
            onPress={() => {
              void run(false);
            }}
          >
            Review live Omni configuration
          </Button>
        </>
      )}
      {busy && <p role="status">Waiting for Unraid. Keep this page open.</p>}
      {error && <p role="alert">{error}</p>}
      {review && (
        <div className={classes("recovery-box")}>
          <h4>Review changes to Omni on Unraid</h4>
          <ul>
            <li>
              Switch sign-in from {review.provider ?? "the current provider"} to{" "}
              {integration.companion_url}. Use Companion’s OIDC credentials and
              scopes. Disable Auth0, SAML and WebAuthn.
            </li>
            <li>
              Change the advertised API address from {review.advertised} to{" "}
              {integration.omni_url}. Register {integration.omni_url}
              /oidc/consume in Companion. Clients using the old address may need
              updating.
            </li>
            <li>
              Enable S3 and replace Omni’s backup settings with bucket{" "}
              <code>omni</code> at {integration.companion_url}. Stop writing
              local backups. Existing files stay in place.
            </li>
          </ul>
          <Disclosure>
            <DisclosureTitle>
              Changed YAML fields ({review.changes.length})
            </DisclosureTitle>
            <DisclosurePanel>
              <ul>
                {review.changes.map((path) => (
                  <li key={path}>
                    <code>{path}</code>
                  </li>
                ))}
              </ul>
            </DisclosurePanel>
          </Disclosure>
          <p>
            Unraid saves a private copy of omni.yaml before restarting Omni. If
            startup or the backup update fails, it attempts to restore the YAML.
            Check the S3 resource separately.
          </p>
          <h4>Authorize the backup update</h4>
          <p>
            While signed in to your current Omni as an administrator, open
            Settings → Service Accounts. Create a temporary Admin account with a
            short key lifetime. Or run this from a terminal already
            authenticated to Omni:
          </p>
          <code className={documentClass("code")}>
            omnictl serviceaccount create companion-setup -r Admin -t 1h
          </code>
          <p>
            Paste only the value of OMNI_SERVICE_ACCOUNT_KEY. Companion uses it
            for this operation. Delete the temporary account afterward.
          </p>
          <TextField
            label="Temporary Omni service account key"
            type="password"
            autoComplete="off"
            value={key}
            onChange={setKey}
            styles={style({ width: "full" })}
          />
          <Checkbox
            isSelected={confirmed}
            onChange={setConfirmed}
            styles={style({ width: "full", marginY: 12 })}
          >
            I have recovery access to Unraid. Switch Omni sign-in, change the
            advertised address, replace backup settings and restart Omni.
          </Checkbox>
          <Button
            variant="accent"
            isDisabled={!confirmed || !key.trim() || busy}
            onPress={() => {
              void run(true);
            }}
          >
            Apply and restart Omni
          </Button>
        </div>
      )}
    </section>
  );
}
