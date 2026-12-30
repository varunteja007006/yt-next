---
model: glm-5.3-flash
last-updated: 31-12-2026
user: varunteja
---

# Dependency upgrades (security + easy)

- [x] Pin patched transitive deps via pnpm overrides: cross-spawn 7.1.1, minimatch 11.0.25 (scoped >=7), semver 6.3.2 / 7.8.6, source-map-js 1.2.2, zod 4.6.7. `pnpm audit` clean.
- [x] Upgrade easy packages: next 16.5.3, eslint-config-next 16.5.3, prettier 3.10.3, shadcn 4.24.1, @base-ui/react 1.10.0, @base-ui/utils 0.6.0, eslint-config-prettier 10.2.0, @types/react 19.3.4, lucide-react 1.96.0, tw-animate-css 1.5.0.
- [x] Run lint, type-check, and a production build after each phase.
- [x] Deferred majors left untouched: typescript (TS7 line), eslint 10, @types/node 26.
