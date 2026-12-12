[Architecture](../../../README.md) / [Build pipeline](../README.md)

# Frontend compilation

## Contract

Install pinned dependencies. Patch duplicate React Aria declaration properties without changing dependency runtime behavior. Compile Spectrum macros and TypeScript into web/dist. Keep development proxy routes aligned with the backend.

```mermaid
flowchart LR
    n0["npm ci"] --> n1["Declaration patch"] --> n2["Type checking"] --> n3["Vite bundle"]
    n4["Source"] --> n5["ESLint"]
    n3 --> n6["Static directory"]
```

## Implementation

- Implementation [web/index.html](../../../../../web/index.html)
- Implementation [web/package.json](../../../../../web/package.json)
- Implementation [web/package-lock.json](../../../../../web/package-lock.json)
- Implementation [web/vite.config.ts](../../../../../web/vite.config.ts)
- Implementation [web/tsconfig.json](../../../../../web/tsconfig.json)
- Implementation [web/eslint.config.mjs](../../../../../web/eslint.config.mjs)
- Implementation [web/delivery/build/web-build/patch-dependency-types.mjs](../../../../../web/delivery/build/web-build/patch-dependency-types.mjs)

**Related modules** · [Frontend test suite](../../verification/vitest/README.md)

## Acceptance scenario

After a dependency update inspect whether both declaration patches remain necessary. Run mise run web:check and verify CSP compatibility.

**Related tests** · [csp.test.tsx](../../../../../web/delivery/verification/vitest/csp.test.tsx) · [frontend.test.tsx](../../../../../web/delivery/verification/vitest/frontend.test.tsx)
