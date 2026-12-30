# backend

The services on thaw.run, deployed together as one Vercel project.

| Part                                | Address                        | What it does                                                                              |
| ----------------------------------- | ------------------------------ | ----------------------------------------------------------------------------------------- |
| [API](#api)                         | `api.thaw.run`                 | Signs Floe in to GitHub, Linear and Notion                                                |
| [Update redirects](#updatesthawrun) | `updates.thaw.run`, `thaw.run` | Redirects the apps' update checks to their updates repos, and `thaw.run` to `getthaw.app` |

## API

A NestJS app in `src`.

```bash
bun install
bun run start:dev
```

Copy `.env.example` to `.env` and fill it in. `APP_URL` is the address the API runs at.

### OAuth

Floe signs in to GitHub, Linear and Notion through the API. The API adds the client secret to the token request. It stores nothing.

| Route                                    | What it does                                                                                                              |
| ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| `GET /v1/floe/oauth/:provider/authorize` | Redirects to the provider's sign-in page. Needs `state` and `code_challenge`.                                             |
| `GET /floe/oauth/callback/:provider`     | Redirects to `floe://oauth/callback` with the provider's query.                                                           |
| `POST /v1/floe/oauth/:provider/token`    | Exchanges a code (`grant_type: authorization_code`) or a refresh token (`grant_type: refresh_token`) for an access token. |
| `GET /health`                            | Reports that the API is up.                                                                                               |

Errors come back as `{ error, error_description }`. The callback has no version, so its address at the providers stays the same across versions.

`:provider` is `github`, `linear` or `notion`. Each provider's OAuth app needs `<APP_URL>/floe/oauth/callback/:provider` as its redirect URL.

```mermaid
sequenceDiagram
    participant Floe
    participant API
    participant Provider

    Floe->>API: GET /v1/.../authorize?state&code_challenge
    API->>Provider: 302 to the sign-in page
    Provider->>API: GET /callback/:provider?code&state
    API->>Floe: 302 to floe://oauth/callback?code&state
    Floe->>API: POST /v1/.../token { grant_type, code, code_verifier }
    API->>Provider: Token request with the client secret
    Provider->>API: Access token
    API->>Floe: Access token
```

# updates.thaw.run

The address Floe and Punkto check for updates. It serves nothing itself. Each request is redirected to the app's updates repo on GitHub, which holds the feed and the files.

| Request                                   | Goes to                                                            |
| ----------------------------------------- | ------------------------------------------------------------------ |
| `updates.thaw.run/<app>/appcast.xml`      | `thaw-app.github.io/<app>-updates/appcast.xml`                     |
| `updates.thaw.run/floe/appcast-arm64.xml` | `thaw-app.github.io/floe-updates/appcast-arm64.xml`                |
| `updates.thaw.run/<app>/<tag>/<file>`     | `github.com/thaw-app/<app>-updates/releases/download/<tag>/<file>` |

`<app>` is `floe` or `punkto`. The rules are in [`vercel.json`](vercel.json).

The project also answers for `thaw.run` itself, which has no page of its own. Every request there, and `updates.thaw.run/`, goes to `getthaw.app`.

## Changing a rule

Released apps have these paths built in, so a path that has shipped must keep working. Add a rule for a new app, and change only the destination of an existing one.

The redirects are temporary (307) on purpose. An app asks this address again on every check, so a changed destination reaches every installed copy.

## Deploying

The repository is the Vercel project `backend`, with the repository root as its root directory. A merge to `main` deploys the API and the redirects.
