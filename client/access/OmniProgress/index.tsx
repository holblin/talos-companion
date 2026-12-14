import { style } from "@react-spectrum/s2/style" with { type: "macro" };
import type { Review } from "../../backups/RecoveryEvidence";

const existing = [
  "Access",
  "Connect",
  "Review",
  "Restart",
  "Backups",
  "Verify",
];
const fresh = ["Configure", "Start", "Backups", "Verify"];

export function reviewStep(review: Review) {
  const restart = review.mode === "new" ? 1 : 3;
  if (!review.reachable || !review.login) return restart;
  if (review.expected && review.uploads[review.expected]) return restart + 3;
  return review.backup_applied ? restart + 2 : restart + 1;
}

export default function OmniProgress({
  step,
  mode = "existing",
}: {
  step: number;
  mode?: "existing" | "new";
}) {
  const stages = mode === "existing" ? existing : fresh;
  const complete = step === stages.length;
  return (
    <div className={style({ marginBottom: 16 })}>
      <p
        role="status"
        className={style({
          font: "heading-sm",
          marginTop: 0,
          marginBottom: 12,
        })}
      >
        {complete
          ? "Setup verified · Signed snapshot received"
          : `Step ${String(step + 1)} of ${String(stages.length)} · ${stages[step] ?? ""}`}
      </p>
      <ol
        aria-label="Omni setup progress"
        className={style({
          display: "grid",
          gridTemplateColumns: {
            default: "repeat(2, minmax(0, 1fr))",
            sm: "none",
          },
          gridAutoFlow: { default: "row", sm: "column" },
          gridAutoColumns: "minmax(0, 1fr)",
          rowGap: 12,
          columnGap: 4,
          padding: 0,
          margin: 0,
          listStyleType: "none",
        })}
      >
        {stages.map((stage, index) => (
          <li
            key={stage}
            aria-current={step === index ? "step" : undefined}
            className={style({ minWidth: 0 })}
          >
            <div
              aria-hidden="true"
              className={
                index < step
                  ? style({
                      height: 6,
                      borderRadius: "full",
                      backgroundColor: "positive-800",
                    })
                  : index === step
                    ? style({
                        height: 6,
                        borderRadius: "full",
                        backgroundColor: "accent-800",
                      })
                    : style({
                        height: 6,
                        borderRadius: "full",
                        backgroundColor: "gray-300",
                      })
              }
            />
            <div
              className={style({
                font: "body-xs",
                textAlign: "center",
                marginTop: 4,
                overflowWrap: "anywhere",
              })}
            >
              <span aria-hidden="true">
                {index < step ? "✓" : String(index + 1)}{" "}
              </span>
              <span
                className={style({
                  display: "inline",
                })}
              >
                {index === step ? <strong>{stage}</strong> : stage}
              </span>
              {index < step && (
                <span
                  className={style({
                    position: "absolute",
                    width: 1,
                    height: 1,
                    overflow: "hidden",
                  })}
                >
                  {" "}
                  completed
                </span>
              )}
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}
