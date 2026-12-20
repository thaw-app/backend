# backend

The services on thaw.run. The API lives at the root, and `updates` is its own Vercel project.

| Folder               | Address                        | What it does                                                                              |
| -------------------- | ------------------------------ | ----------------------------------------------------------------------------------------- |
| [`updates`](updates) | `updates.thaw.run`, `thaw.run` | Redirects the apps' update checks to their updates repos, and `thaw.run` to `getthaw.app` |

## API

A NestJS app in `src`.

```bash
bun install
bun run start:dev
```
