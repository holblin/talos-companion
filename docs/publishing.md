# Docker Hub and Unraid distribution

Application source and the independently authored template bundle are public under MIT.
Omni itself retains its own upstream license and EULA. Publication followed a full-history,
tracked-file and Actions-log credential audit; see [the audit record](security-audit.md).

## Release target

This checkout targets `holblin/talos-companion:0.3.24`. Confirm availability on [Docker Hub](https://hub.docker.com/r/holblin/talos-companion/tags) before distributing the generated bundle or running the helper. See the [installation paths](../README.md#install-companion).

## Publication history

- Historical image [0.3.0](https://hub.docker.com/r/holblin/talos-companion/tags), also tagged `latest` and `sha-f52aa607c4a8d84b556dd0de3dd3336d73145bed`.
- Its digest is `sha256:a9cc0c11ec67558bb4c0f385148bd1f00fc123cece9ca611fc2460ced39432bc`. All three tags resolved to that image at publication. Registry verification confirms Linux amd64, one filesystem layer, UID `99:100`, and the Rust entrypoint. The compressed layer is 8,137,040 bytes.
- [The 0.3.0 publishing run](https://github.com/holblin/talos-companion/actions/runs/42323185429) passed six frontend tests, strict application checks, owner recovery tests, the 320 MiB streaming recovery test, secret scanning, automatic startup-secret permission checks, and container/template checks before upload. This release adds React Spectrum S2, its style macro, TanStack Router and Query, and successful HTTP responses for frontend deep links. Docker Hub credentials remain an encrypted GitHub Actions secret.
- Version 0.2.2 was published at digest `sha256:eedb0d14a86eeaf3cadaa7ab47ecce3117532c9f44ec9d03e84f0b46b6757898`; [its publishing run](https://github.com/holblin/talos-companion/actions/runs/41950924879) is retained for reference.
- Version 0.1.0 was published at digest `sha256:c7d653fbef035575e11a7425a26fb2ce32d270b04a63e90d891d665a57b8fec8`.
- `.github/workflows/release.yml` can build, test, and package the image without uploading it.
- Publishing is an explicit manual workflow choice, off by default. Ordinary commits never push images.
- `delivery/operations/unraid/prepare-unraid.ps1` generates a separate template-only repository in `dist/community-apps`.
- Public templates: [holblin/talos-companion-unraid](https://github.com/holblin/talos-companion-unraid), with Companion and Omni XML, an Omni example configuration and installation guides.
- Future registry uploads use the saved Docker Hub secret. Public repository availability does not automatically add templates to the Community Apps catalog; its submission/review is separate.

## One-time Docker Hub setup

1. Sign in to [Docker Hub](https://hub.docker.com/) as `holblin` and create repository
   `talos-companion`. Choose its visibility explicitly before uploading anything.
   A private repository works for your own authenticated Unraid server. A future
   Community Apps listing should use an image users can pull publicly.
2. Create a Docker Hub personal access token with read/write image permissions and an expiration.
   Do not grant delete permission. Do not paste it into chat or commit it to this repository.
3. Save it as repository Actions secret `DOCKERHUB_TOKEN` at
   [GitHub Actions secrets](https://github.com/holblin/talos-companion/settings/secrets/actions).
   The repository Actions variable `DOCKERHUB_USERNAME` is `holblin`.
4. Optionally paste `deploy/dockerhub-description.md` into the Docker Hub repository description.

Docker's [GitHub Actions guide](https://docs.docker.com/build/ci/github-actions/)
documents the token and username configuration. Configure image visibility on Docker Hub:
an image push must not be used to guess or change the namespace's default privacy setting.

## Build and publish

Open [Prepare or publish Docker Hub image](https://github.com/holblin/talos-companion/actions/workflows/release.yml)
and choose **Run workflow**. Select the intended ref and enter its exact Cargo package version without a leading v. Update the Rust and npm manifests and lockfiles, workflow default, Compose pin, `.env.example`, helper and installation guides together. The bundle generator takes its pin from the npm manifest. After generating the bundle, run `node --test delivery/verification/http/docker-interface.mjs`. CI checks those pins and release builds also compare the requested version and generated repository before upload.

- Leave **publish** unchecked to test and download build artifacts without uploading an image.
- Check **publish** only after the Docker Hub repository and Actions secret exist.

Both modes run frontend formatting, strict type-aware linting, TypeScript checking,
Rust formatting, Clippy, unit tests, HTTP/S3 recovery tests, and the 320 MiB streaming test.
The container matrix verifies all four connector variants, each with two filesystem layers:
certificates/selected connectors, then the static Rust binary and compiled frontend.
It rejects unexpected files (including the Tailscale CLI) and runs container smoke tests.

The publishing matrix loads each variant's verified image archive, rather than rebuilding it.
Published tags are the version and `sha-<full Git commit>`. Stable versions also update
`latest`; prereleases do not. Both connectors use the unsuffixed tags. Cloudflare-only,
Tailscale-only and connector-free images append `-cloudflare`, `-tailscale` and `-minimal`
to each tag. The corresponding Docker build arguments are `CONNECTORS=both` (default),
`cloudflare`, `tailscale` and `minimal`. Do not reuse released version numbers. Linux amd64 is
the supported image architecture. Image archives expire from GitHub artifacts after one day;
template bundles expire after 30 days. Keep needed release artifacts separately.

After an upload, verify the image from a clean host:

```sh
docker pull "holblin/talos-companion:${VERSION:?Set VERSION to the published tag}"
docker image inspect "holblin/talos-companion:${VERSION:?Set VERSION to the published tag}" --format '{{len .RootFS.Layers}}'
# Newly built releases must print 2; historical releases retain their original layout.
```

`deploy/compose.hub.yaml` runs the registry image without source access or a local build.
Use it only after the selected image tag exists. Retain `.env` and persistent appdata privately.

## Prepare the Unraid template repository

The release workflow creates artifact `unraid-template-repository`. To generate
the same files locally using PowerShell 7:

```powershell
./delivery/operations/unraid/prepare-unraid.ps1 -DockerHubNamespace holblin `
  -TemplateRepository holblin/talos-companion-unraid `
  -OutputDirectory dist/community-apps
```

The output contains exactly:

```text
README.md
LICENSE
ca_profile.xml
icon.svg
templates/talos-companion.xml
templates/omni.xml
omni-config.example.yaml
omni-install.md
```

The application and independently authored template files use MIT. Omni's own upstream
license and EULA remain separate. Public raw XML URLs resolve from the template repository.

For a private manual installation, after the image exists, copy the generated XML to
`/boot/config/plugins/dockerMan/templates-user/my-talos-companion.xml` on your Unraid server,
then open **Docker → Add Container** and choose the template. If the image is private,
authenticate Docker on that server before pulling it. No catalog submission is needed
for this manual installation.

## Community Apps listing — deferred

The [official submission requirements](https://ca.unraid.net/submit/help) call for a public
active repository, an OSI-approved license, `ca_profile.xml`, valid templates, and a Validate/Scan pass.
The generated bundle supplies the template files separately from the application source.

Public distribution and catalog review are separate:

1. Publish an image that Unraid users can pull, and test installation and recovery on an actual Unraid server.
2. Maintain public repository `holblin/talos-companion-unraid`, with Issues enabled.
   Upload only the eight generated template files. Never upload the application checkout,
   `.env`, local test data, keys, or backup files.
3. Confirm the icon, `TemplateURL`, support link, and image URL resolve publicly.
4. Sign in at [Community Apps submissions](https://ca.unraid.net/submit), then Validate
   and Scan the template repository. Review and submit the listing through your Unraid account.
   Submission includes agreement to Unraid's terms, so the account owner should complete that final step.
5. Address moderator feedback and keep the template and image tags updated together.

Companion 0.3.0 has been installed and reported healthy on Unraid. Its saved template pins the published 0.3.0 image. The update retained the existing appdata mount, ports, public URL, and initialized installation. The live health endpoint and all five frontend routes returned HTTP 200, and the Spectrum S2 sign-in page was verified in the browser. Recovery semantics are covered by isolated integration tests. The Omni
template is validated against upstream configuration but has not been live-deployed.
Community Apps catalog acceptance has not been requested or claimed.
