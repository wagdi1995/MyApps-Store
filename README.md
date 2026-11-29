# MyApps-Store

Public application catalog and APK distribution repository for the **WA STORE** Android marketplace.

This repository is the single source of truth for the marketplace. It requires **no backend server, no Firebase, and no external cloud storage**. The Android client reads public files; the Electron administration app publishes with a fine-grained GitHub token.

## Repository layout

| Path | Purpose |
| --- | --- |
| `apps.json` | Versioned public catalog. Only `published` applications are shown by the Android client. |
| `categories.json` | Public category list. |
| `schema/apps.schema.json` | JSON Schema for `apps.json`. |
| `icons/<app-id>/...` | Application icons. |
| `screenshots/<app-id>/...` | Application screenshots. |
| `scripts/validate-catalog.mjs` | Dependency-free catalog validator used by CI. |
| `.github/workflows/validate-catalog.yml` | Validates the catalog on every push and pull request. |

APK binaries are **never committed to Git**. They are attached to GitHub Releases. The catalog stores the release asset URL, byte size and SHA-256 checksum so the Android client can verify downloads.

## Public endpoints

Replace `wagdi1995` with the GitHub account or organization that owns this repository:

- Catalog: `https://raw.githubusercontent.com/wagdi1995/MyApps-Store/main/apps.json`
- Categories: `https://raw.githubusercontent.com/wagdi1995/MyApps-Store/main/categories.json`
- Releases: `https://github.com/wagdi1995/MyApps-Store/releases`

The Android client must use the raw catalog URL above and must not include any GitHub token.

## Catalog schema

`apps.json` is validated by `schema/apps.schema.json`. The required fields for each application are:

```text
id, name, package_name, description, developer, category, icon_url,
screenshots, version_name, version_code, apk_url, release_url,
apk_size, sha256, min_sdk, target_sdk, changelog, status,
created_at, updated_at, published_at
```

`versions` is an optional array that preserves the complete release history for the application. New versions keep the same stable `id` and `package_name`.

`status` is one of `published`, `unpublished`, `archived`, `draft`. The Android marketplace only lists `published` entries. Unpublishing or archiving never deletes release assets automatically.

## Publishing flow

Publishing is initiated manually from the **WA STORE ADMIN** Electron application:

1. Validate the APK and extract package name, version, SDK levels, icon and SHA-256.
2. Create (or reuse) a release tagged `app-<package>-v<version>-<code>`.
3. Stream the APK to the GitHub Release asset endpoint with progress, then verify the uploaded byte size.
4. Upload the icon and screenshots through the Contents API.
5. Update `apps.json` with SHA-based conflict retries, preserving every other application record.
6. Re-read the catalog and release asset to verify the publication.

Retries are idempotent: the deterministic tag, asset name and catalog merge prevent duplicate releases, duplicate assets and duplicate version entries.

## GitHub authentication

Create a **fine-grained Personal Access Token**:

- Repository access: **Only select repositories** → `MyApps-Store`
- Permissions: **Contents: Read and write**
- No other permissions are required.

Store the token only in the Electron application. It is encrypted with Electron `safeStorage` (Windows DPAPI) and never exposed to the renderer, committed to Git, or written to logs.

## Local validation

```bash
node scripts/validate-catalog.mjs
```

The validator checks JSON shape, unique package names, stable IDs, status values, checksum format, and version history consistency.

