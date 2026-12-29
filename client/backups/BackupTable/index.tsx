import {
  Disclosure,
  DisclosureTitle,
  DisclosurePanel,
} from "@react-spectrum/s2/Disclosure";
import { Link } from "@react-spectrum/s2/Link";
import { style } from "@react-spectrum/s2/style" with { type: "macro" };
import { backupTime, type Backup } from "../backupPresentation";
import type { Report } from "../RecoveryEvidence";
import type { ReactNode } from "react";

type Snapshot = NonNullable<Report["inventory"]>[number];

function size(bytes: number) {
  return bytes < 1000
    ? String(bytes) + " B"
    : bytes < 1000000
      ? (bytes / 1000).toFixed(1) + " KB"
      : (bytes / 1000000).toFixed(2) + " MB";
}

export default function BackupTable({
  backups,
  snapshots,
  names,
  snapshotDetails,
  archiveDetails,
}: {
  backups: Backup[];
  snapshots: Snapshot[];
  names: Record<string, string>;
  archiveDetails?: (name: string) => ReactNode;
  snapshotDetails: (file: Snapshot) => ReactNode;
}) {
  const rows = [
    ...backups.map((file) => ({
      file,
      date: backupTime(file.name),
      snapshot: null,
    })),
    ...snapshots.map((file) => ({
      file,
      date: new Date(file.time * 1000),
      snapshot: file,
    })),
  ].sort(
    (a, b) =>
      (b.date?.getTime() ?? -Infinity) - (a.date?.getTime() ?? -Infinity),
  );

  return (
    <ol
      aria-label="Backup history"
      className={style({ padding: 0, margin: 0, minWidth: 0, width: "full" })}
    >
      {rows.map(({ file, date, snapshot }) => (
        <li
          key={snapshot ? snapshot.cluster + "/" + file.name : file.name}
          className={style({
            display: "flex",
            flexWrap: "wrap",
            alignItems: "start",
            gap: 12,
            borderTopWidth: 1,
            borderTopStyle: "solid",
            borderTopColor: "gray-300",
            paddingY: 12,
            overflowWrap: "anywhere",
          })}
        >
          <div className={style({ flexGrow: 1, flexBasis: 320, minWidth: 0 })}>
            <Disclosure>
              <DisclosureTitle>
                <span>
                  <strong>
                    {snapshot
                      ? "Omni snapshot · " +
                        (names[snapshot.cluster] || snapshot.cluster)
                      : "Recovery archive"}
                  </strong>
                  {" · "}
                  {date ? (
                    <time dateTime={date.toISOString()}>
                      {date.toLocaleString()}
                    </time>
                  ) : (
                    "Creation date unavailable"
                  )}
                  {" · "}
                  <span title={String(file.bytes) + " bytes"}>
                    {size(file.bytes)}
                  </span>
                </span>
              </DisclosureTitle>
              <DisclosurePanel>
                <div
                  className={style({
                    display: "flex",
                    flexDirection: "column",
                    gap: 8,
                    paddingTop: 8,
                    minWidth: 0,
                  })}
                >
                  <code>
                    {snapshot
                      ? "/data/receiver/omni/" +
                        snapshot.cluster +
                        "/" +
                        file.name
                      : "/data/backups/" + file.name}
                  </code>
                  <span>{file.bytes.toLocaleString()} bytes</span>
                  {snapshot ? (
                    snapshotDetails(snapshot)
                  ) : (
                    <>
                      <span>Encrypted recovery file · Local storage</span>
                      {archiveDetails?.(file.name)}
                    </>
                  )}
                </div>
              </DisclosurePanel>
            </Disclosure>
          </div>
          {!snapshot && (
            <Link
              href={`/api/backups/${encodeURIComponent(file.name)}`}
              download
              aria-label={"Download " + file.name}
            >
              Download
            </Link>
          )}
        </li>
      ))}
    </ol>
  );
}
