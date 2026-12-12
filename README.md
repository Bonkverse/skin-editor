Bonkverse Skin Editor
=====================

A web editor for making **bonk.io skins**: place, colour and arrange bonk.io's 115 shapes on the ball, then wear the skin in bonk.io or publish it to [Bonkverse](https://bonkverse.io).

- **Live:** <https://editor.bonkverse.io>
- **Railway:** service `bv-skin-editor` in the Bonkverse project (<https://bv-skin-editor-production.up.railway.app/>)

The editor is being rebuilt under **RFC-0005 (Skin editor revamp)**: a new interface on Bonkverse/ui on top of the engine in `src/engine`. Phase 0 (this cleanup) comes first.

Stack
-----

- **Frontend:** React 19 + Vite, drawing to one `<canvas>`
- **Colour picker:** React Aria Components
- **Server:** Express (`server.js`): serves the built editor and the SVG→PNG render API Bonkverse uses for skin images
- **Package manager:** pnpm (`packageManager` in `package.json`; Railway installs from `pnpm-lock.yaml`)
- **Deploy:** Railway (Railpack), behind Cloudflare

Project structure
-----------------

```
skin-editor/
├── public/output_shapes/   # the 115 bonk.io shapes as SVG (1.svg … 115.svg)
├── src/
│   ├── engine/             # skins, conversion, validation, rendering, shapes, canvas drawing,
│   │                       # undo, overlay colours: no React (see src/engine/README.md)
│   ├── canvas/EditorCanvas.jsx
│   ├── hooks/              # editor state: shapes, camera, overlay, interaction
│   ├── panels/, components/, modals/   # the current interface
│   ├── api/, auth/         # calls to bonkverse.io
│   ├── App.jsx, main.jsx, index.css
├── tests/                  # node --test: decoding, import, shapes, conversion, validation, undo, engine boundary
├── server.js               # static host + render API
└── .github/workflows/ci.yml
```

Local development
-----------------

```bash
corepack enable          # once, so `pnpm` matches the version in package.json
pnpm install
pnpm dev                 # http://localhost:5173
```

The editor talks to bonkverse.io for login, Wear and Publish. Copy `.env.example` to `.env` and point `VITE_BONKVERSE_BASE_URL` at a local Bonkverse (default `http://localhost:8000`).

Checks (CI runs all three on every pull request):

```bash
pnpm run lint
pnpm test
pnpm run build
```

Production
----------

Railway builds with `pnpm install --frozen-lockfile` and `npm run build`, then starts `node server.js` (the `start` script), which serves `dist/` on `PORT`. `dist/` is build output and isn't committed. Railway's build and deploy settings live in its dashboard.

`editor.bonkverse.io` is a Cloudflare-proxied CNAME to Railway (SSL mode Full).

Known limitations
-----------------

- bonk.io rounds floats, so positions can differ very slightly in game.
- bonk.io drops a whole skin with more than 16 layers; the editor warns but doesn't stop you.
- The editor assumes bonk.io's default ball radius.

Philosophy
----------

This editor is part of the larger **Bonkverse** ecosystem, a community-driven effort to preserve bonk.io creativity, give creators better tools, and make attribution, discovery and sharing possible.

Contributing
------------

Pull requests are welcome, especially for UI polish, performance, editor UX and coordinate accuracy. Keep each change focused, and make sure lint, tests and the build pass.

AI usage
--------

Yes this code was made with the help of ChatGPT. What does this mean? It means that most likely the code you're about to see is gonna be shit.
The purpose of making this repo public and open source is to step away from AI-generated code into something useful and made by community members.

We hope that you'll bear with us as we undergo this transition of being more community and developer friendly :)

## Native compatibility and AI research references

- [Native Bonk.io skin specification](docs/bonk-skin-specification.md)
- [Compatibility audit](docs/native-compatibility-audit.md)
- [Skin engine and AI roadmap](docs/skin-engine-ai-roadmap.md)

These documents complement RFC-0005; they do not block the beta release on AI research. Start with native compatibility fixtures and keep draft flexibility separate from strict wearable export.
