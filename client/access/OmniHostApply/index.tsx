import { AlertDialog, DialogTrigger } from "@react-spectrum/s2/AlertDialog";
import { Button } from "@react-spectrum/s2/Button";
import { ButtonGroup } from "@react-spectrum/s2/ButtonGroup";
import { useEffect, useEffectEvent, useState } from "react";
import { api } from "../../shell/api";
import type { Integration } from "../OmniSetup";

type Host = {
  available: boolean;
  status: null | {
    running: boolean;
    phase: string;
    success?: boolean;
    at?: number;
  };
};

const endpoint = "/api/omni/host";

export default function OmniHostApply({
  request,
  disabled,
  onDownload,
  onApplied,
}: {
  request: {
    integration: Integration;
    primary_config: string;
    revision: string;
    migrate_address: boolean;
  };
  disabled: boolean;
  onDownload: () => void;
  onApplied: () => void;
}) {
  const [host, setHost] = useState<Host>();
  const [stage, setStage] = useState<"idle" | "starting" | "tracking">("idle");
  const [warning, setWarning] = useState("");
  const applied = useEffectEvent(onApplied);
  const migrating = request.migrate_address;

  useEffect(() => {
    if (migrating || stage === "starting") return;
    let cancelled = false;
    let timer: number;
    // Only a POST acknowledged in this review can advance setup.
    let observedRunning = false;
    const previous = host?.status;
    async function check() {
      try {
        const result = await api<Host>(endpoint);
        if (cancelled) return;
        setHost(result);
        const current = result.status;
        if (current?.running) {
          observedRunning = true;
          setWarning("");
          timer = window.setTimeout(() => void check(), 2000);
        } else if (observedRunning && stage === "idle") {
          setWarning("");
        } else if (stage === "tracking") {
          setStage("idle");
          if (
            current?.success === true &&
            !current.running &&
            (observedRunning ||
              !previous?.success ||
              (current.at !== undefined && current.at > (previous.at ?? 0)))
          ) {
            setWarning("");
            applied();
          } else if (current?.success !== false) {
            setWarning(
              "Could not confirm this restart. Check Omni on the host before continuing.",
            );
          } else {
            setWarning("");
          }
        }
      } catch {
        if (cancelled || (!observedRunning && stage !== "tracking")) return;
        setWarning(
          "Waiting for host status. Check Omni directly if this continues.",
        );
        timer = window.setTimeout(() => void check(), 2000);
      }
    }
    void check();
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [migrating, stage]);

  async function start() {
    setWarning("");
    setStage("starting");
    try {
      const result = await api<{ started: boolean }>(endpoint, {
        confirmed: true,
        request,
      });
      if (result.started) {
        setStage("tracking");
        return;
      }
    } catch {
      // Never display raw host errors or configuration contents.
    }
    setWarning(
      "Could not confirm the request. Check the host before retrying.",
    );
    setStage("idle");
  }

  const running = stage !== "idle" || host?.status?.running;
  return (
    <>
      <ButtonGroup slot={null}>
        <Button
          variant="accent"
          isDisabled={disabled || !!running}
          onPress={onDownload}
        >
          Download reviewed omni.yaml
        </Button>
        {!migrating && host?.available && (
          <DialogTrigger>
            <Button variant="secondary" isDisabled={disabled || !!running}>
              Apply on host…
            </Button>
            <AlertDialog
              title="Replace omni.yaml and restart Omni?"
              variant="destructive"
              primaryActionLabel="Apply and restart Omni"
              cancelLabel="Cancel"
              autoFocusButton="cancel"
              onPrimaryAction={() => {
                if (!disabled && !running) void start();
              }}
            >
              The configured host must still have the exact file you uploaded.
              Keep independent access to the host in case sign-in fails.
              Replacing the file and restarting Omni will interrupt service. The
              helper checks API health and attempts rollback on failure.
              Rollback can fail and require manual recovery. After restart,
              verify the new sign-in and S3 backup.
            </AlertDialog>
          </DialogTrigger>
        )}
      </ButtonGroup>
      {!migrating && (warning || running || host?.status) && (
        <p role="status">
          {warning ||
            (running
              ? "Applying Omni configuration and checking Omni API health…"
              : host?.status?.success
                ? "Last host apply succeeded. Verify the new sign-in and S3 backup."
                : "Last host apply failed. Check Omni and verify rollback on the host before retrying.")}
        </p>
      )}
    </>
  );
}
