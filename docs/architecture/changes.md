[Architecture](README.md)

# Review a structural change

The checked-in specifications describe current behavior. Draft the proposed behavior in the affected module before changing its implementation. Keep proposals clearly marked until the code and verification agree.

Apply the [Layer Zero recovery test](priorities.md#how-to-review-future-changes) before adding a dependency. Document what the owner can still do with the target cluster offline and how to recover if the host is also lost.

## A review sequence

1. **Locate the owner.** Follow the subsystem index or [HTTP catalog](server/routes.md). Search the handbook for the source path to find its implementation link.
2. **State the change.** Describe the caller, input, preconditions, visible result and behavior on failure. Identify one invariant that must survive. For a new module add matching child folders in the [source and handbook trees](README.md#find-the-matching-source). Link the README from its parent and add an implementation link using the same format as a sibling.
3. **Draw the boundary.** Update the affected flow and its parent if a dependency crosses subsystems. Distinguish data persisted locally, data sent externally and state lost on restart.
4. **Plan compatibility.** State what happens to existing volumes, old archives, pending work and older clients. Specify how an operator can recover if rollout stops halfway.
5. **Make the claim testable.** Add a success and a rejection case. Link the tests and record any remaining manual checks. Update the route table and the owner’s HTTP list together.
6. **Reconcile the specification.** Replace superseded behavior when the implementation lands. Record the decision and evidence in the change review so future readers can recover the reasoning.

## Example proposal checklist

For a new remote archive destination, review each question before implementation.

| Boundary | Question | Evidence |
| --- | --- | --- |
| Configuration | Can the service load an old Store without this field? | Deserialize a previous fixture |
| Authorization | Which users can configure it and which values leave the server? | Member rejection and redacted overview |
| Scheduling | What happens if the target becomes unavailable? | Timer test and failed transfer with local readback |
| Data loss | When can the destination prune earlier copies? | Failed publication preserves prior copies |
| Interface | Can the administrator distinguish local success from remote failure? | Warning visible next to the completed job |
| Rollback | Can the schedule return to local storage without contacting the target? | Disable remote scheduling and restart |

## Checks

Run from the repository root with Python 3.10+ and Git.

```sh
python delivery/verification/architecture/check_architecture.py
```

The [checker](../../delivery/verification/architecture/check_architecture.py) runs in CI. It checks local link targets, parent navigation, module contracts, Mermaid block presence, unique implementation links and matching source directories. It compares the route table and module HTTP lists with literal Axum registrations. It includes untracked, non-ignored files in the application and delivery paths. If routing moves to another file or changes syntax, update the extractor. It does not validate prose, execute acceptance scenarios, resolve Markdown anchors or render diagrams.

Use the project checks that exercise the change. Run `mise run web:install` before frontend checks on a clean checkout.

| Boundary | Command or guide |
| --- | --- |
| Rust | `mise run check` |
| HTTP, S3, accounts and restore | `mise run web:build` followed by `mise run test` |
| Browser build and component tests | `mise run web:check` |
| Deployment | [Verification workflow](../../.github/workflows/ci.yml) |
| Real environment | [Connections](../connections.md) · [Omni](../omni.md) · [Google Drive](../google-drive.md) |

The current diagrams are editable Mermaid blocks and a static SVG. When changing a process or volume boundary, review both the system context and deployment map.
