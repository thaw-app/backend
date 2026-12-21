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

Copy `.env.example` to `.env` and fill it in. `APP_URL` is the address the API runs at.

### OAuth

Floe signs in to GitHub, Linear and Notion through the API. The API adds the client secret to the token request. It stores nothing.

| Route                                    | What it does                                                    |
| ---------------------------------------- | --------------------------------------------------------------- |
| `GET /v1/floe/oauth/:provider/authorize` | Redirects to the provider's sign-in page. Needs `state`.        |
| `GET /floe/oauth/callback`               | Redirects to `floe://oauth/callback` with the provider's query. |
| `POST /v1/floe/oauth/:provider/token`    | Exchanges a code or a refresh token for an access token.        |
| `GET /health`                            | Reports that the API is up.                                     |

Errors come back as `{ error, error_description }`. The callback has no version, so its address at the providers stays the same across versions.

`:provider` is `github`, `linear` or `notion`. Each provider's OAuth app needs `<APP_URL>/floe/oauth/callback` as its redirect URL.

```mermaid
sequenceDiagram
    participant Floe
    participant API
    participant Provider

    Floe->>API: GET /v1/.../authorize?state&code_challenge
    API->>Provider: 302 to the sign-in page
    Provider->>API: GET /callback?code&state
    API->>Floe: 302 to floe://oauth/callback?code&state
    Floe->>API: POST /v1/.../token { code, code_verifier }
    API->>Provider: Token request with the client secret
    Provider->>API: Access token
    API->>Floe: Access token
```
