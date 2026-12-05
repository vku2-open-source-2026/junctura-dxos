<!-- SPDX-FileCopyrightText: 2026 Junctura Contributors -->
<!-- SPDX-License-Identifier: Apache-2.0 -->

# Third-party inventory

Original Junctura code is Apache-2.0; upstream components retain their own terms.
No third-party application source is copied. Entries describe separately fetched
runtime/development components and their obligations. See
[docs/DEVELOPING.md](docs/DEVELOPING.md#licensing-and-third-party-policy) for the approved project policy.

| Component | Version | Upstream and license | Use and obligations |
| --- | --- | --- | --- |
| Node.js | 24.x; target 24.23.0 in `.node-version` | [Upstream](https://nodejs.org/), [license and bundled notices](https://github.com/nodejs/node/blob/v24.23.0/LICENSE); Node.js code is MIT, bundled components have additional terms | Runtime and built-in HTTP/test tooling. Native runtime is installed separately. Preserve upstream license and bundled notices when redistributing it; review the complete runtime inventory before release. |
| Official Node Docker image | `node:24.23.0-bookworm-slim`, index digest `sha256:f3690d9da7fcdea20facb2f14f08cbd0f6e442164d8b4bae44f11e850597b48f` | [Image source](https://github.com/nodejs/docker-node/tree/main/24/bookworm-slim), [image source license](https://github.com/nodejs/docker-node/blob/main/LICENSE) MIT; Debian/runtime packages have individual licenses | Core runtime base. Upstream notices are retained in the base layers. The [image workflow](.github/workflows/images.yml) publishes Core and Console on GHCR when a version tag is pushed. |
| Console Node build image | `node:26.13.1-bookworm-slim`, index digest `sha256:0042e17d232a87a2cd485be1da7900fca4d10a4ad11b29e9285da1d2e54798c9` | [Image source and license](https://github.com/nodejs/docker-node/blob/main/LICENSE) | Build stage only. The published Console image serves the static bundle with Nginx. |
| actions/checkout | v7.0.1, commit `3d3c42e5aac5ba805825da76410c181273ba90b1` | [Source and MIT license](https://github.com/actions/checkout/tree/3d3c42e5aac5ba805825da76410c181273ba90b1) | GitHub-hosted CI tool; referenced, not vendored. Preserve notices if later copied. Checkout does not persist repository credentials. |
| actions/setup-node | v7.1.0, commit `949feb2413d6458794dcd2491c4babbbce0c15c1` | [Source and MIT license](https://github.com/actions/setup-node/tree/949feb2413d6458794dcd2491c4babbbce0c15c1) | GitHub-hosted CI runtime installer; referenced, not vendored. Preserve notices if later copied. |
| GitHub CLI | 2.103.0 | [Source and MIT license](https://github.com/cli/cli/tree/v2.103.0) | Local publication tooling only, downloaded to temporary storage and verified against the official release asset SHA-256. Not included in Junctura source or images. |

There is no npm dependency graph in the repository root. The optional Console has
its own `console/package-lock.json`; the Console image installs exactly that lock
with `npm ci`. New packages, service images or borrowed assets require inventory
updates and license review before use. This inventory is not a vulnerability or
license audit of the host operating system.

## Layer 1 infrastructure review

These are unmodified upstream OSS images fetched by the operator's Docker engine.
The source repository distributes configuration/adapters, not copies of these
images or upstream source. No derivative upstream source has been produced.
Bundled OS/library notices stay in the original image layers. A future binary
image bundle or registry release needs a complete package inventory and any
required corresponding-source offers; process separation alone is not an exemption.

| Component/image | Exact pin | Verified upstream terms and edition | Integration/obligations |
| --- | --- | --- | --- |
| Keycloak OSS | `26.8.1`, `sha256:79c623a22abacf3fe6c00a5fb30f5b7843d717b234033b80995891c06116d244` | [Apache-2.0](https://github.com/keycloak/keycloak/blob/26.8.1/LICENSE.txt), [official container](https://www.keycloak.org/server/containers) | Hosted OIDC/SSO server; keep upstream licenses/notice content and Java/base OS notices. No modifications or vendor source copying. |
| Nginx OSS official image | `stable-bookworm`, `sha256:552e7481ca93ffccd046aa658dbbed22caefbc09c66fa7cd247cbb90b8a5c609` | [BSD-2-Clause](https://nginx.org/LICENSE), [official image source](https://github.com/nginx/docker-nginx) | Hosted reverse proxy/auth-request gateway and packaged static Console server; BSD notices must accompany binary redistribution. Debian and bundled library terms also apply. No Nginx Plus dependency. |
| PostgreSQL official image | `17-bookworm`, `sha256:858bb5e98eed02eb8cafbcdc007f9a65d1b613972028944a8ec2133ccaf80d27` | [PostgreSQL](https://www.postgresql.org/about/licence/), [official image source](https://github.com/docker-library/postgres) | Hosted persistence with separate database roles; preserve PostgreSQL copyright/permission and base-package notices. No source changes. |
| PostgREST OSS | `v16.5`, `sha256:1347d7552b88f17832912c06afbf7c43209af6eeeb60834b04aae12c9bd9d5cc` | [MIT](https://github.com/PostgREST/postgrest/blob/v16.5/LICENSE), [image build source](https://github.com/PostgREST/postgrest/tree/v16.5) | Hosted data API. Preserve copyright/permission notice for any redistribution; SQL authorization uses upstream RLS support. |
| SeaweedFS OSS | `4.48`, `sha256:4e61d15fd35994cb1e43e1e553dff106794841fd9a99ade2fc8c8bfce4d7872d` | [Apache-2.0](https://github.com/seaweedfs/seaweedfs/blob/4.48/LICENSE), [image source](https://github.com/seaweedfs/seaweedfs/tree/4.48/docker) | Hosted filer/object storage; not the Enterprise image. Preserve Apache notices and base-package obligations if redistributed. |
| Flowable REST OSS | `8.0.0`, `sha256:708dfa32f27b93180bb6e7a30684d881d995fe257f5b8413e14b20a55c25672d` | [Apache-2.0](https://github.com/flowable/flowable-engine/blob/flowable-8.0.0/LICENSE), [image/base source](https://github.com/flowable/flowable-engine/tree/flowable-8.0.0/docker) | Hosted BPMN engine via REST, without a Junctura GUI. Java runtime, fonts and Alpine packages have separate terms; retain their notices and review corresponding-source requirements before binary distribution. |
| ClamAV (Debian image) | `1.5.4`, `sha256:c21aa18cc0a358678255a3dfb343a4555b58f71b97d7b869df8fdf7ea0a5b4b1` | [GPL-2.0-only](https://github.com/Cisco-Talos/clamav/blob/clamav-1.5.4/COPYING.txt), [official Docker docs](https://docs.clamav.net/manual/Installing/Docker.html), [clamav-debian image](https://hub.docker.com/r/clamav/clamav-debian) | Isolated malware scanner on the internal `scanner` network. GPLv2 applies to the ClamAV programs; Junctura does not modify or vendor ClamAV source. Binary redistribution of the image requires preserving GPL notices and corresponding-source offers for GPLv2 components. Signature databases have separate upstream terms from Cisco Talos. |
| OpenBao | `2.7.3`, `sha256:ba4b133eb9586630024e71a617e66f37f29cc3534cdd46a6233e098ceded8dc9` | [MPL-2.0](https://github.com/openbao/openbao/blob/v2.7.3/LICENSE), [official image](https://hub.docker.com/r/openbao/openbao) | Self-hosted secrets manager for application runtime secrets. MPL-2.0 covered-file obligations apply if OpenBao source files are modified; Junctura ships configuration/adapters only. Alpine base packages retain their own notices. |
| Typesense | `30.2`, `sha256:610f2d34b1f93d00762869da2c67736775e5798d19a2c8b91b014b8a0cc1e110` | [GPL-3.0](https://github.com/typesense/typesense/blob/v30.2/LICENSE.txt) (single license, no source-available or enterprise-licensed components), [official image](https://hub.docker.com/r/typesense/typesense) | Derived search index on the internal `searchnet` network; no published port. Unmodified upstream image, run as a separate service; Junctura does not modify its source and communicates with it only over HTTP, shipping just an adapter and configuration. GPL-3.0 source-offer obligations apply to anyone who modifies Typesense or redistributes its image. The index holds no authoritative data and is rebuilt from PostgreSQL and the Filer. |
| Prometheus | `v3.15.1`, `sha256:fa3302279710be2f21a8301ec17a8b4f2301fd829bd113839b3b6b02b6f191a2` | [Apache-2.0](https://github.com/prometheus/prometheus/blob/v3.15.1/LICENSE), [official image](https://hub.docker.com/r/prom/prometheus) | Optional metrics store (compose `monitoring` profile), loopback port only, scraping on the internal `monitoring` network. Unmodified upstream image; keep Apache-2.0 and `NOTICE` content and base-image notices if redistributed. |
| Grafana OSS | `12.4.15`, `sha256:2894082f6cf7081aefdc1389265c04000812309208c190d75e8c65f7a30e4b7e` | [AGPL-3.0](https://github.com/grafana/grafana/blob/v12.4.15/LICENSE), [official image](https://hub.docker.com/r/grafana/grafana) | Optional dashboards (compose `monitoring` profile), loopback port only. OSS edition, not Enterprise. Unmodified upstream image run as a separate network service; Junctura ships only provisioning files and does not link to or modify Grafana source. AGPL-3.0 source-offer obligations apply to anyone who modifies Grafana or redistributes its image. |

The review above establishes source provenance, selected edition and the current
configuration-only hosting model. It is not a claim that every transitive binary
package has passed a redistribution or vulnerability audit. Junctura does not
strip upstream license material, republish images or change their licensing.

## Contract-validation tooling

REUSE SPDX validation uses `requirements-reuse.txt` (`reuse==6.2.0`,
[GPL-3.0-or-later](https://github.com/fsfe/reuse-tool/blob/v6.2.0/LICENSES/GPL-3.0-or-later.txt)
with additional dependency licenses). It is a CI/development tool only and is not
shipped in the Core image.

The Foundation OpenAPI milestone reuses these validators in development/CI via
`requirements-contracts.txt`; they are not copied into the Core image or added as
npm/runtime dependencies. Python must be 3.10+. CI installs exact package pins.
On Python <3.13, referencing also uses typing-extensions 4.15.0
([PSF-2.0 and bundled notices](https://github.com/python/typing_extensions/blob/4.15.0/LICENSE));
its installed distribution metadata was verified as PSF-2.0. Preserve those notices
if redistributed. No packages were installed locally for this milestone.

The official [OpenAPI 3.1 metaschema](https://spec.openapis.org/oas/3.1/schema/2022-10-07)
is fetched into memory, not vendored; SHA-256
`da01ba28852cac0de53893797cb8d1942bc3b05084f526dcc216717dec314ed0`
pins its reviewed bytes. CI requires HTTPS access and fails on a digest change.

`integration/provider-network.mjs` uses the host `openssl` CLI only to generate
ephemeral self-signed certificates for loopback transport tests. It is not a
Core runtime dependency, is not installed in the Core image, and no generated
key is committed. The observed host tool was OpenSSL 3.6.1 (Strawberry Perl
distribution on the development machine); the Ubuntu 24.04 CI runner supplies
its own OpenSSL 3.x. OpenSSL 3.x is Apache-2.0
([upstream](https://github.com/openssl/openssl),
[license](https://www.openssl.org/source/license.html)); preserve its notices
only if the tool is later redistributed.

The Capability v1 documentation was checked using the already installed Python 3.14.3 environment ([PSF terms and bundled notices](https://docs.python.org/3/license.html)), jsonschema 4.23.0 ([MIT](https://github.com/python-jsonschema/jsonschema/blob/v4.23.0/COPYING)), [referencing 0.37.0](https://pypi.org/project/referencing/0.37.0/), [attrs 25.4.0](https://pypi.org/project/attrs/25.4.0/), [rpds-py 0.30.0](https://pypi.org/project/rpds-py/0.30.0/) and [jsonschema-specifications 2025.9.1](https://pypi.org/project/jsonschema-specifications/2025.9.1/) (each reports MIT in its installed distribution metadata). These are host validation tools, not new Junctura runtime/package dependencies, vendored sources or shipped binaries. No packages were installed for that earlier documentation task. Preserve each upstream distribution license if these tools are later bundled. The official OpenAPI validation schema was fetched into memory from its standards publisher, not copied into Junctura.

## Junctura Console frontend package dependencies

The optional `console/` package uses modern open-source frontend libraries for the operator control plane. None are copied into the headless Core or distributed as part of the core PaaS runtime.

| Package | Version | License | Upstream repository | Use and obligations |
| --- | --- | --- | --- | --- |
| React & React DOM | 19.3.1 / 19.3.1 | MIT | [facebook/react](https://github.com/facebook/react) | UI component tree and rendering runtime. MIT license notice preserved. |
| Lucide React | 1.84.0 | ISC | [lucide-icons/lucide](https://github.com/lucide-icons/lucide) | Accessible SVG infrastructure iconography. ISC terms preserved. |
| clsx | 2.1.1 | MIT | [lukeed/clsx](https://github.com/lukeed/clsx) | Conditional CSS class composition. MIT notice preserved. |
| tailwind-merge | 3.7.0 | MIT | [dcastil/tailwind-merge](https://github.com/dcastil/tailwind-merge) | Conflict-free Tailwind class merging. MIT notice preserved. |
| Tailwind CSS | 4.3.5 | MIT | [tailwindlabs/tailwindcss](https://github.com/tailwindlabs/tailwindcss) | Build-time CSS utility token processing. Zero runtime overhead. |
| Vite | 6.4.5 | MIT | [vitejs/vite](https://github.com/vitejs/vite) | Build tool and local development server. The packaged Console does not use Vite preview. |
| Vitest | 4.1.12 | MIT | [vitest-dev/vitest](https://github.com/vitest-dev/vitest/tree/v4.1.12) | Development-only test runner; reviewed upgrade removes vulnerable mocker/tinypool graph. Exact transitives remain in console/package-lock.json. |
| Testing Library React | 16.3.3 | MIT | [testing-library/react-testing-library](https://github.com/testing-library/react-testing-library) | User-centric DOM testing utilities. |
| jsdom | 26.1.0 | MIT | [jsdom/jsdom](https://github.com/jsdom/jsdom) | Test DOM environment. MIT notice preserved. |
| @testing-library/jest-dom | 6.9.1 | MIT | [testing-library/jest-dom](https://github.com/testing-library/jest-dom) | DOM assertions for tests. MIT notice preserved. |
| @vitejs/plugin-react | 4.7.0 | MIT | [vitejs/vite-plugin-react](https://github.com/vitejs/vite-plugin-react) | React transform for Vite. MIT notice preserved. |
| TypeScript | 5.9.3 | Apache-2.0 | [microsoft/TypeScript](https://github.com/microsoft/TypeScript) | Build-time type checking. Apache-2.0 notice preserved. |
| @types React and Node packages | 19.3.3 / 19.3.0 / 22.20.5 | MIT | [DefinitelyTyped](https://github.com/DefinitelyTyped/DefinitelyTyped) | Development-only type declarations. MIT notices preserved. |

The Console loads Inter and JetBrains Mono stylesheets from Google Fonts at runtime;
the font files are not bundled in the image. Inter and JetBrains Mono are distributed
under the SIL Open Font License 1.1. An offline environment falls back to the system
font stack; no font asset is claimed as Junctura-owned.

The packaged Console runtime image copies `LICENSE`, `NOTICE` and this inventory
to `/usr/share/licenses/junctura/`; the Nginx and Debian base-layer notices remain
in the image. The static build is served by Nginx, not by a Node runtime.

The build also generates `THIRD-PARTY-NOTICES.txt` from installed runtime package
license/notice files and serves it with the static Console. See the current [Console lockfile](console/package-lock.json), the previous
[lock inventory snapshot](docs/security/console-dependencies.json), the
[container SPDX inventory](docs/security/container-packages.json) and
[scope/findings](docs/archive/SECURITY_REVIEW.md). Lightning CSS's unmodified MPL-2.0 build
tools and caniuse-lite's CC-BY-4.0 build data are fetched only during builds;
redistributing builder layers or node_modules requires their upstream terms.

## Local audit tools

pip-audit 2.10.0 ([source](https://github.com/pypa/pip-audit), Apache-2.0)
is installed only in ignored `.cache/audit-tools` for advisory checks of pinned
contract dependencies. Docker Desktop's separately installed Docker Scout 1.24.0
performs image CVE and SBOM analysis. Neither tool nor its dependencies are bundled
in Junctura source archives or runtime images. npm's built-in audit/SBOM commands
inspect the Console lockfile. See [review scope](docs/archive/SECURITY_REVIEW.md).

