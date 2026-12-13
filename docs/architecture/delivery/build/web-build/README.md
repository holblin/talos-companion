[Architecture](../../../README.md) / [Build pipeline](../README.md)

# Frontend compilation

## Contract

Install pinned dependencies. Patch duplicate React Aria declaration properties without changing dependency runtime behavior. Compile Spectrum macros and TypeScript into dist/client. Keep development proxy routes aligned with the backend.

```mermaid
flowchart LR
    n0["npm ci"] --> n1["Declaration patch"] --> n2["Type checking"] --> n3["Vite bundle"]
    n4["Source"] --> n5["ESLint"]
    n3 --> n6["Static directory"]
```

## Implementation

- Implementation [package.json](../../../../../package.json)
- Implementation [package-lock.json](../../../../../package-lock.json)
- Implementation [vite.config.ts](../../../../../vite.config.ts)
- Implementation [tsconfig.json](../../../../../tsconfig.json)
- Implementation [eslint.config.mjs](../../../../../eslint.config.mjs)
- Implementation [delivery/build/web-build/patch-dependency-types.mjs](../../../../../delivery/build/web-build/patch-dependency-types.mjs)

**Related modules** · [Frontend test suite](../../verification/vitest/README.md)

## Acceptance scenario

After a dependency update inspect whether both declaration patches remain necessary. Run mise run web:check and verify CSP compatibility.

**Related tests** · [csp.test.tsx](../../../../../delivery/verification/vitest/csp.test.tsx) · [frontend.test.tsx](../../../../../delivery/verification/vitest/frontend.test.tsx)
