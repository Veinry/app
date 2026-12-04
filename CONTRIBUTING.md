# Contributing to Veinry App

Thank you for contributing to the open-source Veinry frontend (`GPL-3.0-only`).

## Getting Started

1. Ensure [Bun](https://bun.sh/) is installed.
2. Install dependencies and create your local `.env`:
   ```bash
   bun install
   cp .env.example .env
   ```
3. Run the verification suite before and after making changes:
   ```bash
   bun run typecheck
   bun run test
   bun run build:all
   ```

## Conventions

- **API Types**: `src/api/schema.d.ts` is generated from `contracts/openapi.json` via `bun run api:gen`. Do not hand-edit `schema.d.ts`.
- **Forms & Validation**: Use `noValidate` on forms paired with `<FieldError />` and `fieldInvalidClass(...)` from `src/components/FormFieldError.tsx`, and use custom Frost Cobalt inputs from `src/components/CustomInputs.tsx` instead of native `<select>` or native browser checkboxes.
- **SSR Compatibility**: Guard browser globals (`window`, `document`, `URL.createObjectURL`, `crypto.randomUUID`) so `src/entry-server.tsx` renders cleanly during SSR without hydration mismatches.
- **Pull Requests**: Keep changes focused and include Vitest coverage in `src/**/*.test.{ts,tsx}` for new user flows or bug fixes.

## License

By contributing to this repository, you agree that your contributions will be licensed under `GPL-3.0-only`.
