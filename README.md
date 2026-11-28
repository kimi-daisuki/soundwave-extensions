# Soundwave Community Extensions

This repository publishes adapters for services that implement the `soundwave.media.v1` extension ABI. Each adapter runs as a sandboxed data provider in a compatible media host.

## Add this repository

In a compatible host, add the repository index URL:

`https://<community-account>.github.io/<repository>/repo.json`

Review the repository signing key fingerprint shown by the host before trusting the repository. Releases publish `repo.json`, the signed `index.min.json`, its detached signature, package archives, and extension icons to the `repo` branch.

## Extension authoring

Each extension lives under `extensions/<name>/` and contains a `manifest.json` plus `src/main.js`. The manifest declares `soundwave.media.v1`, ABI revision, permissions, runtime entry point, and supported watch behavior. Implement methods as a single ES module with `export default { ... }`. Runtime bundles must be self-contained because the QuickJS-NG host does not load imported modules. Put reusable source helpers in `sdk/`; the build script inlines them into each package entry.

Use only host bridge APIs for network, storage, secrets, and cryptography. Keep credentials in `host.secrets`, propagate TLS trust errors, and map upstream responses to the ABI error codes and data shapes.

## Local build and tests

Requirements: Node.js 22+ and Python 3.

```sh
npm test
node scripts/build-repo.mjs
```

The build creates deterministic ZIP package entries, generated 256×256 sRGB icons, repository indexes, and an Ed25519 signature. A local development keypair is used when `SOUNDWAVE_REPO_SIGNING_KEY` is unset. CI can provide a PKCS#8 PEM or base64-encoded DER private key through that variable.

## Contributions

Contributions should include adapter changes, focused mock-host tests, and updated package metadata when releasing a new version. Keep each adapter service-specific and avoid adding service branding or third-party marks to generated assets.
