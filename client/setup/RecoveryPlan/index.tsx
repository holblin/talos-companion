import { Button, ButtonGroup } from "@react-spectrum/s2/ButtonGroup";
import { useState } from "react";
import { documentClass } from "../../components/layout";

type Props = {
  issuer: string;
  version: string;
  destination: string;
};

function issuerOrigin(issuer: string) {
  try {
    const url = new URL(issuer);
    if (url.protocol === "https:" || url.protocol === "http:")
      return url.origin;
  } catch {
    // Leave an invalid issuer for the owner to fill in offline.
  }
  return "____________________";
}

function checklist({ issuer, version, destination }: Props) {
  const target =
    destination === "local"
      ? "Local storage (/data/backups)"
      : destination === "mounted"
        ? "Mounted directory"
        : destination === "network"
          ? "NFS / SMB"
          : destination === "drive"
            ? "Google Drive"
            : "____________________";
  const release =
    /^v?\d+\.\d+\.\d+(?:-(?:alpha|beta|rc|server)(?:\.\d+)?)?$/.test(version)
      ? version
      : "________";

  return `Companion offline recovery checklist
Prepared ${new Date().toISOString().slice(0, 10)} UTC. Store off-host and refresh after changes.
Use storage references only. Never write passwords, keys, tokens or signed URLs here.

Installation and independent access
Companion ${release}   Issuer ${issuerOrigin(issuer)}
Omni version ________   Talos ________   Kubernetes ________   Docker ________
Offline images, Compose file and version-specific restore guides ____________________
Host IP, subnet, gateway, DNS and time source __________________________________
Local HTTPS proxy, ports, certificate and trust store references ____________________
Omni hostname, node routes and Kubernetes API endpoint _________________________
Configured destination (verify the copy) ${target}
Off-host .tcb folder, archive date and filename __________________________________
Does the destination share Companion’s physical host? [ ] Yes [ ] No [ ] Unknown
If yes or unknown, make and check a copy on another physical host.
Independent share or Drive login and MFA recovery references ____________________
Original archive passphrase reference ____________________   Admin login __________
Separate Omni database backup and date ______________________________________
Omni encryption key and configuration references ________________________________
Git repository, revision and Git credentials reference _____________________________

Isolated recovery drill
[ ] Isolate the replacement network from live nodes, DNS and services. Assume the old host and cluster are offline. Prevent scheduled writes to production storage.
[ ] Retrieve the .tcb independently from the share, offline media or Drive. A Drive token inside the archive cannot retrieve it. Stage copies of all recovery material.
[ ] Start the recorded Companion image with empty persistent storage. Restore local DNS and HTTPS for the same issuer. Re-enroll connectors separately if needed.
[ ] Open the issuer. Use the new setup token from private startup logs or the setup-token file. Choose restore, upload the .tcb and supply its original passphrase. Save the new installation passphrase separately for future backups.
[ ] Sign in and inspect snapshots and vault files. Only uploaded vault material is included. Restore Omni’s separate database, configuration and keys using the recorded version’s guide. Check sign-in and access to Companion’s snapshot receiver.
[ ] Recover the isolated Talos control plane from the selected etcd snapshot using the matching guide. Obtain a fresh kubeconfig and run kubectl get nodes against the isolated API. Check cluster identity before reconciling Git workloads.

Drill record
Date and operator ____________________   Elapsed time ____________________
Cluster and newest recovered snapshot ID and timestamp ________________________
API result ____________________   Every undocumented dependency and fix
________________________________________________________________________
________________________________________________________________________
Continue on another sheet as needed. Next drill ____________________`;
}

function download(text: string) {
  const url = URL.createObjectURL(
    new Blob([text], { type: "text/plain;charset=utf-8" }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = "companion-recovery-checklist.txt";
  link.click();
  setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 0);
}

export default function RecoveryPlan(props: Props) {
  const [blocked, setBlocked] = useState(false);

  function printPlan() {
    const page = window.open("about:blank", "_blank");
    setBlocked(!page);
    if (!page) return;
    page.opener = null;
    const doc = page.document;
    doc.title = "Companion recovery checklist";
    for (const section of checklist(props).split("\n\n")) {
      const [title, ...lines] = section.split("\n");
      const heading = doc.createElement("h2");
      heading.textContent = title ?? "";
      doc.body.append(heading);
      for (const line of lines) doc.body.append(line, doc.createElement("br"));
    }
    page.print();
  }

  return (
    <section aria-label="Offline recovery checklist">
      <p className={documentClass("p")}>
        Fill in storage references offline and keep the checklist away from this
        host. Refresh it after changes. Never include secrets or signed links.
      </p>
      <ButtonGroup>
        <Button type="button" variant="secondary" onPress={printPlan}>
          Print recovery checklist
        </Button>
        <Button
          type="button"
          variant="secondary"
          onPress={() => {
            download(checklist(props));
          }}
        >
          Download checklist (.txt)
        </Button>
      </ButtonGroup>
      {blocked && (
        <p role="alert" className={documentClass("p")}>
          The print window was blocked. Download the checklist and print it from
          a text editor.
        </p>
      )}
    </section>
  );
}
