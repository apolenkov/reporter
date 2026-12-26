# Collect feedback during a local demo

From the repository root, run `pnpm deps:up` to start the
[local dependencies](onboarding-environment.md). For a new demo database,
follow the [guarded setup with sample data](onboarding-database.md#5-database).
Then start the web app and API together:

```sh
pnpm demo:feedback
```

Open <http://127.0.0.1:3000> and sign in with a demo account. The toolbar
appears after sign-in. This command moves the API from its usual development
port 3002 to 127.0.0.1:4747. Next.js forwards same-origin requests under
`/api/v1/agentation` to the authenticated adapter. The server determines
authorship and permissions and stores annotations in PostgreSQL.

## Connect Claude Code

A client configured with only `http://127.0.0.1:4747` requests `/sessions`.
The adapter expects `/api/v1/agentation/sessions`. If your client already uses
the full base URL below with `--mcp-only`, keep it. If your own standalone
Agentation server occupies port 4747, close its session before starting the demo.

To use a session-specific configuration, run this in a second terminal at the
repository root. This session excludes other configured MCP servers.

```sh
claude --strict-mcp-config --mcp-config '{"mcpServers":{"reporter-feedback":{"command":"sh","args":["scripts/feedback-demo.sh","mcp"]}}}'
```

The client starts agentation-mcp with `--mcp-only` and the base URL
`http://127.0.0.1:4747/api/v1/agentation`. Both processes need
[agent authorization](onboarding-environment.md). Keep browser cookies out of MCP.
Verify delivery by reading the annotation through the client.

## Check delivery and layout

1. In a clean browser profile, sign in as a demo admin and open
   [Periods](http://127.0.0.1:3000/admin?tab=periods). Enable Preserve log
   in DevTools Network and reload. Check the document's Content-Security-Policy.
   The connect-src directive allows HTTP and WebSocket only on 127.0.0.1:3000.
2. Select the page heading with the toolbar, enter a unique sample comment
   and save. Check the session creation POST on first use, the annotation
   POST, the confirmation GET and the events stream. Toolbar requests should
   use only 127.0.0.1:3000 under `/api/v1/agentation`. Verify a 2xx write and
   a persistent marker after reload. Record only the method, path without
   query parameters and status. Do not save HAR files, authorization headers
   or cookies.
3. Find the session with `agentation_list_sessions`. Call `agentation_get_pending`
   with its ID and compare the comment, element and element path with the
   selected heading. Reload and verify there is exactly one annotation.
   Access errors or missing text or targets fail this check.
4. In the page console, run `fetch("https://example.invalid/", { method: "HEAD" })`.
   Verify that connect-src blocks the request before it reaches the network.
   DNS and CORS errors do not prove this. Leave webhooks unset.
5. At 100% zoom, capture the viewport at 1440 × 900 and 360 × 800 with the
   toolbar collapsed, expanded, editing, after submission and with search
   focused after scrolling through the list. Use names such as `360-editor.png`.
   Try the free lower-right margin on desktop and the space below the header
   on mobile. Keep search, period creation and row actions accessible.
   Repeat on Jobs with a populated queue. If you drag the collapsed launcher,
   capture and assess both the original and adjusted positions.

Run this snippet in DevTools for each capture. It reports control types and
overlap in square pixels. For each overlap, inspect the image and try clicking
the control with element selection off. Check the editor bounds and submit
button separately.

```js
const toolbar = document.querySelector("agentation-toolbar").shadowRoot;
const box = toolbar.querySelector("[data-agentation-toolbar]").getBoundingClientRect();
const controls = "button,input,textarea,select,a[href],[role=button],[contenteditable=true]";
console.table(
  [...document.querySelectorAll(controls)]
    .filter((el) => el.checkVisibility())
    .map((el) => {
      const r = el.getBoundingClientRect();
      const width = Math.max(0, Math.min(box.right, r.right) - Math.max(box.left, r.left));
      const height = Math.max(0, Math.min(box.bottom, r.bottom) - Math.max(box.top, r.top));
      return { tag: el.tagName, area: width * height };
    })
    .filter(({ area }) => area > 0),
);
```

## Production build

Run `pnpm --dir apps/web build` followed by `pnpm check:feedback-build`.
Both `.next/static` and `.next/server` must contain files. The check rejects
widget code markers, toolbar attributes and port 4747 in both trees, plus
the delivery path `/api/v1/agentation` in client files. Historical labels,
link parameters and standalone loopback references are allowed.
See [the development-only feedback policy](adr/0029-agentation-is-a-development-only-feedback-channel.md).

## License

Agentation 3.1.2 ships abbreviated [PolyForm Shield 1.0.0](https://polyformproject.org/licenses/shield/1.0.0)
terms in `apps/web/node_modules/agentation/LICENSE`. Local feedback on the
reporting application appears permitted while it does not compete with the
software or the licensor's products or services that include it. Preserve notices
and include the license when redistributing. Review the competition clause and
obtain any necessary permissions before offering a separate feedback service.
