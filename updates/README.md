# updates.thaw.run

The address Floe and Punkto check for updates. It serves nothing itself. Each request is redirected to the app's updates repo on GitHub, which holds the feed and the files.

| Request                               | Goes to                                                            |
| ------------------------------------- | ------------------------------------------------------------------ |
| `updates.thaw.run/<app>/appcast.xml`  | `thaw-app.github.io/<app>-updates/appcast.xml`                     |
| `updates.thaw.run/<app>/<tag>/<file>` | `github.com/thaw-app/<app>-updates/releases/download/<tag>/<file>` |

`<app>` is `floe` or `punkto`. The rules are in [`vercel.json`](vercel.json).

The project also answers for `thaw.run` itself, which has no page of its own. Every request there, and `updates.thaw.run/`, goes to `getthaw.app`.

## Changing a rule

Released apps have these paths built in, so a path that has shipped must keep working. Add a rule for a new app, and change only the destination of an existing one.

The redirects are temporary (307) on purpose. An app asks this address again on every check, so a changed destination reaches every installed copy.

## Deploying

This folder is the Vercel project `updates`, with the folder as its root directory. A merge to `main` that changes the folder deploys it.
