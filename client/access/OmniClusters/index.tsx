import { Button } from "@react-spectrum/s2/Button";
import { StatusLight } from "@react-spectrum/s2/StatusLight";
import { style } from "@react-spectrum/s2/style" with { type: "macro" };
import { useQuery } from "@tanstack/react-query";
import Card from "../../components/Panel";
import { api } from "../../shell/api";

type ComponentVersion = {
  version: string | null;
  configured: boolean;
  state: "available" | "current" | "unknown" | "busy" | "failed";
  update: string | null;
};
type Inventory =
  | { configured: false }
  | {
      configured: true;
      endpoint: string;
      clusters: {
        name: string;
        talos: ComponentVersion;
        kubernetes: ComponentVersion;
      }[];
    };

function Version({ label, value }: { label: string; value: ComponentVersion }) {
  const messages = {
    available: `Update available · ${value.update ?? ""}`,
    current: "Up to date",
    unknown: "Update status unknown",
    busy: "Upgrade in progress",
    failed: "Upgrade failed",
  };
  const variants = {
    available: "informative",
    current: "positive",
    unknown: "neutral",
    busy: "notice",
    failed: "negative",
  } as const;
  return (
    <div>
      <div>
        {label} <strong>{value.version ?? "Unknown"}</strong>
        {value.configured && value.version && " (configured)"}
      </div>
      <StatusLight variant={variants[value.state]}>
        {messages[value.state]}
      </StatusLight>
    </div>
  );
}

export default function OmniClusters({ userId }: { userId: string }) {
  const query = useQuery({
    queryKey: ["admin", userId, "omni-clusters"],
    queryFn: () => api<Inventory>("/api/omni/clusters"),
    retry: false,
    staleTime: 60000,
  });
  const data = query.data;
  return (
    <Card title="Omni clusters">
      {query.isError ? (
        <p role="alert">{query.error.message}</p>
      ) : !data ? (
        <p role="status">Reading cluster versions…</p>
      ) : !data.configured ? (
        <p>
          To see cluster versions and available updates, set
          OMNI_READER_ENDPOINT and OMNI_READER_KEY on Companion using an Omni
          Reader service account.
        </p>
      ) : (
        <>
          <p>{data.endpoint}</p>
          {data.clusters.length === 0 ? (
            <p>No clusters visible to this Reader account.</p>
          ) : (
            <ul className={style({ listStyleType: "none", padding: 0 })}>
              {data.clusters.map((cluster) => (
                <li
                  key={cluster.name}
                  className={style({
                    display: "grid",
                    gridTemplateColumns: {
                      default: "1fr",
                      md: "repeat(3, minmax(0, 1fr))",
                    },
                    gap: 12,
                    paddingY: 12,
                    overflowWrap: "anywhere",
                  })}
                >
                  <strong>{cluster.name}</strong>
                  <Version label="Talos OS" value={cluster.talos} />
                  <Version label="Kubernetes" value={cluster.kubernetes} />
                </li>
              ))}
            </ul>
          )}
        </>
      )}
      {(query.isError || data?.configured) && (
        <Button
          variant="secondary"
          isDisabled={query.isFetching}
          onPress={() => {
            void query.refetch();
          }}
        >
          {query.isFetching ? "Refreshing…" : "Refresh clusters"}
        </Button>
      )}
    </Card>
  );
}
