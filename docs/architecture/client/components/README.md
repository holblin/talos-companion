[Architecture](../../README.md) / [Browser application](../README.md)

# Shared UI primitives

## Contract

Keep these controls independent of endpoint paths. Preserve accessible names, keyboard interaction, pending states and focus behavior. Follow the [frontend conventions](../../../../client/AGENTS.md).

```mermaid
flowchart TD
    n0["Layout"] --> n1["Panel"] --> n2["Help"]
    n3["Forms"] --> n4["Field"]
    n3 --> n5["File picker"]
    n6["Tables"] --> n7["Sorting"]
    n6 --> n8["Removal dialog"]
    n9["Server data"] --> n10["Query feedback"]
    n9 --> n11["Masked secret"]
```

## Modules

- [Shared layout styles](layout/README.md) — Centralize responsive layout and document typography using Spectrum style macros.
- [Table sorting](tableSorting/README.md) — Use numeric subtraction or the en-US numeric collator.
- [Document section](Panel/README.md) — Expose a labelled section with optional heading and anchor.
- [Form field adapter](Field/README.md) — Map labels, required state and descriptions to Spectrum controls.
- [Single file selection](FilePicker/README.md) — Forward accepted types and disabled state.
- [Contextual disclosure](ContextHelp/README.md) — Render the supplied title and children in a Spectrum Disclosure.
- [Query feedback](QueryNotice/README.md) — Check errors before the pending state.
- [Destructive action confirmation](RemoveAction/README.md) — Offer a regular or compact action trigger and require confirmation before removal.
- [Credential display](Secret/README.md) — Mask initially, label each action and copy the underlying value.
