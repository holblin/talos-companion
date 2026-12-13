import { useState } from "react";
import { Button } from "@react-spectrum/s2/Button";
import { Checkbox, CheckboxGroup } from "@react-spectrum/s2/CheckboxGroup";
import {
  Disclosure,
  DisclosurePanel,
  DisclosureTitle,
} from "@react-spectrum/s2/Disclosure";
import { documentClass } from "../../components/layout";
import type { AccessCatalog } from "../AccessPages";

export default function NetworkRepair({
  catalog,
  issuerCheck,
}: {
  catalog: AccessCatalog;
  issuerCheck: string;
}) {
  const [confirmed, setConfirmed] = useState<string[]>([]);
  const local = catalog.accesses.filter((a) => a.integration.profile === "lan");
  return (
    <Disclosure>
      <DisclosureTitle>Network repair and rehearsal</DisclosureTitle>
      <DisclosurePanel>
        <p className={documentClass("p")}>
          Browser address{" "}
          <code className={documentClass("code")}>
            {window.location.origin}
          </code>
          {window.location.origin === catalog.active_issuer
            ? " matches the active issuer."
            : " differs from the active issuer. Signing in here leaves the issuer unchanged."}
        </p>
        <p className={documentClass("p")} role="status">
          Companion check of the active issuer · {issuerCheck}
        </p>
        <h3 className={documentClass("h3")}>Restore the same address first</h3>
        <p className={documentClass("p")}>
          If the subnet changed, find the Docker host in the router’s DHCP
          leases. Reserve its new IP and update local DNS for the original
          hostname. Keep the scheme, hostname and port. Check certificate trust
          and use Check saved URLs below.
        </p>
        <p className={documentClass("p")}>
          For a provider outage, use a trusted LAN device and a Companion admin
          account.{" "}
          {local.length
            ? "Try a saved Local HTTPS address"
            : "No Local HTTPS address saved. Prepare and test Local HTTPS before going offline"}
          {local.map(({ integration }) => (
            <span key={integration.companion_url}>
              {" "}
              <code className={documentClass("code")}>
                {integration.companion_url}
              </code>
            </span>
          ))}
          . If needed, use a trusted local reverse proxy to the published web
          port (8080 by default). Keep the provider connected while you repair
          enrollment.
        </p>
        <h3 className={documentClass("h3")}>If the issuer must change</h3>
        <p className={documentClass("p")}>
          Save an additional URL and open it in a private window. Verify sign-in
          and HTTPS trust from Omni’s host before choosing Migrate public URL.
          Keep the old route and configuration for rollback. Update Omni’s
          issuer, callback and S3 settings, restart Omni and repeat all checks
          before removing the old route. Renaming a Tailscale device loses its
          old hostname.
        </p>
        <CheckboxGroup
          label="Owner confirmations for this rehearsal"
          description="Only check what you tested. Leave offline systems unchecked. Results stay on this page and reset when the issuer changes."
          value={confirmed}
          onChange={setConfirmed}
        >
          <Checkbox value="browser">
            Owner browser — I signed in to Companion over trusted HTTPS at this
            browser address.
          </Checkbox>
          <Checkbox value="login">
            Omni login — I signed in through the active issuer in a fresh
            session.
          </Checkbox>
          <Checkbox value="upload">
            Signed upload — I ran a backup in Omni and found a new snapshot for
            the expected cluster in Companion.
          </Checkbox>
          <Checkbox value="nodes">
            Node connectivity — I confirmed the expected nodes reconnected to
            Omni after the change.
          </Checkbox>
        </CheckboxGroup>
        <p className={documentClass("p")} role="status">
          {confirmed.length} of 4 confirmed by owner
        </p>
        <Button
          variant="secondary"
          isDisabled={!confirmed.length}
          onPress={() => {
            setConfirmed([]);
          }}
        >
          Reset rehearsal
        </Button>
      </DisclosurePanel>
    </Disclosure>
  );
}
