[![Open on npmx.dev](https://npmx.dev/api/registry/badge/version/rollup-plugin-sbom)](https://npmx.dev/package/rollup-plugin-sbom) [![Open on npmx.dev](https://npmx.dev/api/registry/badge/downloads-year/rollup-plugin-sbom)](https://npmx.dev/package/rollup-plugin-sbom) [![Open on npmx.dev](https://npmx.dev/api/registry/badge/engines/rollup-plugin-sbom)](https://npmx.dev/package/rollup-plugin-sbom) [![Open on npmx.dev](https://npmx.dev/api/registry/badge/vulnerabilities/rollup-plugin-sbom)](https://npmx.dev/package/rollup-plugin-sbom)

# rollup-plugin-sbom

Create [SBOMs](https://www.cisa.gov/topics/information-communications-technology-supply-chain-security/sbom) _(Software Bill of Materials)_ in [CycloneDX](https://cyclonedx.org/) format for your [Vite](https://vitejs.dev/) and [Rollup](https://rollupjs.org/) projects, including only the software you're really shipping to production.

> A “software bill of materials” (SBOM) has emerged as a key building block in software security and software supply chain risk management. A SBOM is a nested inventory, a list of ingredients that make up software components.
>
> – [CISA (.gov)](https://www.cisa.gov) [[full article](https://www.cisa.gov/sbom)]

## Documentation

- [Requirements and compatibility](#requirements-and-compatibility)
- [Installation](#installation)
- [Usage guide](#usage)
  - [Usage with Vite](#usage-with-vite)
  - [Usage with Rollup](#usage-with-rollup)
  - [Usage with Rolldown](#usage-with-rolldown)
  - [Configuration options and defaults](#configuration-options)
  - [Debugging](#debugging)
  - [Sequence chart](#sequence-chart)
- [Contributing](#contributing)
  - [Contribution workflow](#workflow)
  - [Make your first contribution](#good-first-issues)
  - [Contributors](#contributors)

---

### Requirements and Compatibility

| Plugin | Vite       | Rollup | Rolldown | Node (latest LTS) | CDX Spec |
| ------ | ---------- | ------ | -------- | ----------------- | -------- |
| v1     | 4, 5       | 3, 4   | -        | 18, 20            | 1.5      |
| v2     | 4, 5, 6    | 3, 4   | -        | 18, 20, 22        | 1.6      |
| v3     | 5, 6, 7, 8 | 4      | 1        | 20, 22, 24        | 1.6      |
| v4     | 6, 7, 8    | 4      | 1        | 22, 24, 26        | 1.7      |

We're always supporting LTS Node.js versions and versions which still have security support.
Plugin support will be dropped once a Node.js version reaches its final EOL.

> [!NOTE]
> We currently support both CommonJS and ESM formats for now. We strongly recommend using the ESM format instead of CommonJS.
> The ESM format is compatible with modern platforms and runtimes, and most new libraries are now distributed only in ESM format.
> Learn more at https://nodejs.org/en/learn/modules/publishing-a-package#how-did-we-get-here

### Installation

You can install the plugin via [NPM](https://www.npmjs.com/package/rollup-plugin-sbom) with your favorite package manager:

```sh
npm install --save-dev rollup-plugin-sbom
pnpm install -D rollup-plugin-sbom
yarn add --dev rollup-plugin-sbom
bun add --dev rollup-plugin-sbom
```

### Usage

#### Usage with [Vite](https://vitejs.dev/)

```ts
import { defineConfig } from "vite";
import sbom from "rollup-plugin-sbom";

export default defineConfig({
  plugins: [sbom()],
});

// or

export default defineConfig({
  build: {
    // use rollupOptions for Vite < 8
    rolldownOptions: {
      plugins: [sbom()],
    },
  },
});
```

#### Usage with [Rollup](https://rollupjs.org/)

```js
import sbom from "rollup-plugin-sbom";

export default {
  plugins: [sbom()],
};
```

#### Usage with [Rolldown](https://rolldown.rs/)

```js
import { defineConfig } from "rolldown";
import sbom from "rollup-plugin-sbom";

export default defineConfig({
  plugins: [sbom()],
});
```

#### Configuration Options

| Name                | Default       | Description                                                                                 |
| ------------------- | ------------- | ------------------------------------------------------------------------------------------- |
| `specVersion`       | `1.7`         | The CycloneDX specification version to use                                                  |
| `rootComponentType` | `application` | The root component type, can be `library` or `application`                                  |
| `outDir`            | `cyclonedx`   | The output directory where the BOM file will be saved.                                      |
| `outFilename`       | `bom`         | The base filename for the SBOM files.                                                       |
| `outFormats`        | `['json']`    | The formats to output. Can be any of `json` and `xml` (note: `xml` requires `xmlbuilder2`). |
| `saveTimestamp`     | `true`        | Whether to save the timestamp in the BOM metadata.                                          |
| `autodetect`        | `true`        | Whether to get the root package registered automatically.                                   |
| `generateSerial`    | `false`       | Whether to generate a serial number for the BOM.                                            |
| `sortLists`         | `true`        | Whether to sort lists in the BOM for deterministic output.                                  |
| `includeWellKnown`  | `true`        | Whether to generate a SBOM in the `well-known` directory.                                   |
| `supplier`          | -             | Provide organizational entity information                                                   |
| `beforeCollect`     | -             | Enhance the BOM before before collecting dependencies                                       |
| `afterCollect`      | -             | Transform the BOM before after collecting dependencies                                      |
| `rootComponent*`    | -             | Describe the root component, see [Root Component](#root-component)                          |

#### Root Component

The root component (`metadata.component`) is the component the SBOM describes. By default it's detected from the
`package.json` of your project. The following options add to or replace what was detected. Lists are appended to
the detected values, single values replace them.

| Name                              | Written to                            | Description                                                                                                               |
| --------------------------------- | ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| `rootComponentName`               | `name`                                | Name of the root component, only used when `autodetect` is `false`                                                        |
| `rootComponentVersion`            | `version`                             | Version of the root component, only used when `autodetect` is `false`                                                     |
| `rootComponentExternalReferences` | `externalReferences`                  | List of `{ url, type, comment? }` references, added alongside the detected ones                                           |
| `rootComponentVCS`                | `externalReferences` (`vcs`)          | URL of the version control system, only added if no `vcs` reference exists (e.g. from `repository` in the `package.json`) |
| `rootComponentBuildSystem`        | `externalReferences` (`build-system`) | URL of the build system, only added if no `build-system` reference exists                                                 |
| `rootComponentProperties`         | `properties`                          | List of `{ name, value }` properties                                                                                      |
| `rootComponentSupplier`           | `supplier`                            | The organization that supplied the root component, same shape as `supplier`                                               |
| `rootComponentDescription`        | `description`                         | Description, replaces the one from the `package.json`                                                                     |
| `rootComponentPublisher`          | `publisher`                           | The person(s) or organization(s) that published the component                                                             |
| `rootComponentCopyright`          | `copyright`                           | Copyright notice                                                                                                          |
| `rootComponentCpe`                | `cpe`                                 | CPE 2.2 or 2.3 string, invalid values fail the build                                                                      |

```js
sbom({
  rootComponentVCS: "https://github.com/acme/my-app",
  rootComponentBuildSystem: "https://ci.example.com/acme/my-app",
  rootComponentExternalReferences: [
    { url: "mailto:team-a@example.com", type: "support", comment: "Team A" },
    { url: "https://chat.example.com/team-a", type: "chat" },
  ],
  rootComponentSupplier: {
    name: "Acme Inc.",
    url: ["https://example.com"],
    contact: [{ email: "security@example.com" }],
  },
});
```

> [!NOTE]
> Two pairs of options look alike but are written to different fields:
> `supplier` writes `metadata.supplier`, `rootComponentSupplier` writes `metadata.component.supplier`, and
> `properties` writes `metadata.properties`, `rootComponentProperties` writes `metadata.component.properties`.

Without a root component (`autodetect: false` and no `rootComponentName`) the `rootComponent*` options are ignored with a
warning. A root component built from `rootComponentName` has no package URL, and its dependencies are only linked when a
`package.json` exists. References with a type the configured `specVersion` doesn't support are skipped with a warning.

Authors and manufacturer of the root component aren't supported yet, as the underlying CycloneDX library doesn't model
them, and the legacy `author` field is deprecated since CycloneDX 1.6. Use `beforeCollect` for anything not covered by
these options.

### Optional Peer Dependencies

Some features require optional peer dependencies — see package.json for version details.

- Serialization to XML on Node.js requires any of:
  - `xmlbuilder2`

### Debugging

This plugin added `debug` logs to gather information about how your SBOM is built so you can
understand why which dependency was added to the graph. To enable debugging, you can set the `logLevel` option to `"debug"`.

```ts
// rollup and rolldown
export default {
  logLevel: "debug",
};

// vite
export default defineConfig({
  build: {
    rollupOptions: {
      logLevel: "debug",
    },
  },
});
```

<details>
<summary>Example output from our <a href="./test/fixtures/resolution/">test fixture "resolution"</a></summary>

General advice on when and how to read the debug information:

- Find out which tools are registered (`Registering tool <name>`)
- Find out which generated bundles are analyzed (`Processing generated module <filename>`)
- Check analyzed third party modules and their tree (`Processing <vendor-module> (imported by <filename> - depends on <transitive-deps>)`)

```text
[plugin rollup-plugin-sbom] Autodetection enabled, trying to resolve root component
[plugin rollup-plugin-sbom] Saving timestamp to SBOM
[plugin rollup-plugin-sbom] Generating serial number for SBOM
[plugin rollup-plugin-sbom] Registering tool rollup-plugin-sbom
[plugin rollup-plugin-sbom] Registering tool vite
[plugin rollup-plugin-sbom] Registering tool rollup
[plugin rollup-plugin-sbom] Processing generated module "index.js"
[plugin rollup-plugin-sbom] Found 4 external modules within "index.js"
[plugin rollup-plugin-sbom] Found 3 unique external modules accross all bundles
[plugin rollup-plugin-sbom] Processing a (imported by /rollup-plugin-sbom/test/fixtures/resolution/node_modules/a/index.js - depends on c)
[plugin rollup-plugin-sbom] Attaching nested dependency "c" to parent component a
[plugin rollup-plugin-sbom] Processing c (imported by /rollup-plugin-sbom/test/fixtures/resolution/node_modules/a/node_modules/c/index.js - depends on none)
[plugin rollup-plugin-sbom] Processing side-effect (imported by /rollup-plugin-sbom/test/fixtures/resolution/node_modules/b/node_modules/side-effect/index.js - depends on none)
[plugin rollup-plugin-sbom] Processing b (imported by /rollup-plugin-sbom/test/fixtures/resolution/node_modules/b/index.js - depends on a, side-effect)
[plugin rollup-plugin-sbom] Attaching nested dependency "a" to parent component b
[plugin rollup-plugin-sbom] Processing a (imported by /rollup-plugin-sbom/test/fixtures/resolution/node_modules/b/node_modules/a/index.js - depends on none)
[plugin rollup-plugin-sbom] Attaching nested dependency "side-effect" to parent component b
[plugin rollup-plugin-sbom] Emitting SBOM asset to plugin-outdir/filename.json
[plugin rollup-plugin-sbom] Emitting SBOM asset to plugin-outdir/filename.xml
[plugin rollup-plugin-sbom] Emitting well-known file to .well-known/sbom
```

</details>

### Sequence chart

```mermaid
sequenceDiagram
  participant Bundler
  box Hook Phases
    participant SB as Start Build
    participant MP as Module Parsed
    participant GB as Generate Bundle
    participant EF as Emit Files
  end
  box Plugin
    participant AN as Analyzer
    participant PR as Package Registry
  end
  activate Bundler
  activate SB
    Bundler->>SB: Register Root Component
    Bundler->>SB: Register Tools
  deactivate SB
  Bundler-->>MP: Invoke for each module
  activate MP
    MP-->>PR: Find and load package.json
  deactivate MP
  activate GB
    Bundler->>GB: Invoke with generated chunks
    AN->>AN: Build tree (recursive)
    GB->>AN: Analyze generated chunk
    AN->>GB: Send module tree
    GB->>PR: Request package.json for module
    PR->>GB: Return normalized package
    GB->>EF: Emit SBOM files
    GB->>EF: Emit Well Known
  deactivate GB
  EF->>Bundler: Finish build
  deactivate Bundler
```

## Contributing

The main purpose of this repository is to continue evolving the plugin, making it faster and easier to use. We are grateful to the community for contributing bugfixes and improvements. Read below to learn how you can take part in improving the plugin.

### Workflow

1. Fork the repository to your personal account
2. Ensure that all tests succeed (`pnpm build-fixtures` & `pnpm test`)
3. Propose changes within a PR to the original repository and write down the information required by the [pull request template](./.github/pull_request_template.md)
4. Wait for an approval for running the required [workflow checks](./.github/workflows/ci.yml) and a code-review from one of the maintainers

### Good First Issues

We have a list of [good first issues](https://github.com/janbiasi/rollup-plugin-sbom/labels/good%20first%20issue) that contain bugs that have a relatively limited scope. This is a great place to get started.

### Contributors

Thanks goes to these wonderful people ([emoji key](https://allcontributors.org/docs/en/emoji-key)):

<!-- ALL-CONTRIBUTORS-LIST:START - Do not remove or modify this section -->
<!-- prettier-ignore-start -->
<!-- markdownlint-disable -->
<table>
  <tbody>
    <tr>
      <td align="center" valign="top" width="14.28%"><a href="https://github.com/janbiasi"><img src="https://avatars.githubusercontent.com/u/4563751?v=4?s=100" width="100px;" alt="Jan R. Biasi"/><br /><sub><b>Jan R. Biasi</b></sub></a><br /><a href="#business-janbiasi" title="Business development">💼</a> <a href="#question-janbiasi" title="Answering Questions">💬</a> <a href="#mentoring-janbiasi" title="Mentoring">🧑‍🏫</a> <a href="https://github.com/janbiasi/rollup-plugin-sbom/commits?author=janbiasi" title="Code">💻</a></td>
      <td align="center" valign="top" width="14.28%"><a href="https://github.com/boostvolt"><img src="https://avatars.githubusercontent.com/u/51777660?v=4?s=100" width="100px;" alt="Jan Kott"/><br /><sub><b>Jan Kott</b></sub></a><br /><a href="https://github.com/janbiasi/rollup-plugin-sbom/commits?author=boostvolt" title="Code">💻</a> <a href="#ideas-boostvolt" title="Ideas, Planning, & Feedback">🤔</a> <a href="#content-boostvolt" title="Content">🖋</a></td>
      <td align="center" valign="top" width="14.28%"><a href="https://github.com/xenobytezero"><img src="https://avatars.githubusercontent.com/u/5059527?v=4?s=100" width="100px;" alt="xenobytezero"/><br /><sub><b>xenobytezero</b></sub></a><br /><a href="https://github.com/janbiasi/rollup-plugin-sbom/issues?q=author%3Axenobytezero" title="Bug reports">🐛</a> <a href="https://github.com/janbiasi/rollup-plugin-sbom/commits?author=xenobytezero" title="Code">💻</a></td>
      <td align="center" valign="top" width="14.28%"><a href="https://github.com/DesselBane"><img src="https://avatars.githubusercontent.com/u/12199480?v=4?s=100" width="100px;" alt="DesselBane"/><br /><sub><b>DesselBane</b></sub></a><br /><a href="https://github.com/janbiasi/rollup-plugin-sbom/issues?q=author%3ADesselBane" title="Bug reports">🐛</a></td>
      <td align="center" valign="top" width="14.28%"><a href="http://goulart.dev"><img src="https://avatars.githubusercontent.com/u/1022916?v=4?s=100" width="100px;" alt="Vinícius Goulart"/><br /><sub><b>Vinícius Goulart</b></sub></a><br /><a href="#maintenance-vsgoulart" title="Maintenance">🚧</a></td>
      <td align="center" valign="top" width="14.28%"><a href="http://prettycoffee.github.io"><img src="https://avatars.githubusercontent.com/u/66521452?v=4?s=100" width="100px;" alt="PrettyCoffee"/><br /><sub><b>PrettyCoffee</b></sub></a><br /><a href="#infra-PrettyCoffee" title="Infrastructure (Hosting, Build-Tools, etc)">🚇</a></td>
    </tr>
  </tbody>
</table>

<!-- markdownlint-restore -->
<!-- prettier-ignore-end -->

<!-- ALL-CONTRIBUTORS-LIST:END -->

## Sponsors

<p align="center">
  <a href="https://sgkb.ch">
    <img src="docs/sponsors/stgallerkb.png" width="250px" />
  </a>
</p>

## License

The plugin is licensed under [MIT License](./LICENSE)
