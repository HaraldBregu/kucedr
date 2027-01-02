# Releasing Kucedr

A release of the desktop app is a Git tag `v<version>` on `main`. From the tag, the **Pipeline**
workflow builds installers for macOS, Windows and Linux and publishes them as a GitHub pre-release.
The builds are not code-signed. The full instructions are in
[Development, testing and deployment](DEVELOPMENT.md#deployment); this page is the entry point.

## In short

1. Run the [release preflight](DEVELOPMENT.md#release-preflight): a clean and current `main`, the
   performance check, the clean-install network check, the third-party notices and the filter
   lists.
2. Set the version with `npm version <version> --no-git-tag-version`, update `CHANGELOG.md`, commit
   and push to `main`.
3. Wait for the pipeline on that commit.
4. Push the one tag `v<version>`. It must equal `v` plus the version in `package.json`, or the
   pipeline stops.
5. Check the release and its files. When it should reach users on the **Stable** update channel,
   promote it with `gh release edit v<version> --prerelease=false`.

## Where to read more

| Subject                                             | Section                                                                       |
| --------------------------------------------------- | ----------------------------------------------------------------------------- |
| Repository variables the build needs                | [One-time GitHub setup](DEVELOPMENT.md#one-time-github-setup)                 |
| Rules that keep a release from starting by accident | [Release safety rules](DEVELOPMENT.md#release-safety-rules)                   |
| The steps, with commands                            | [Release the Electron app](DEVELOPMENT.md#release-the-electron-app)           |
| What each job of the pipeline does                  | [The pipeline](DEVELOPMENT.md#the-pipeline)                                   |
| Installer formats per system                        | [Build installers](DEVELOPMENT.md#build-installers)                           |
| Unsigned builds and what they mean for updates      | [Code signing and notarization](DEVELOPMENT.md#code-signing-and-notarization) |
| Who is offered a release                            | [Update channels](DEVELOPMENT.md#update-channels-seen-from-the-release-side)  |
| A wrong tag, a failed run                           | [Recovery and troubleshooting](DEVELOPMENT.md#recovery-and-troubleshooting)   |

Plugins are released from the plugin catalogue's own repository, one release per plugin version;
see [The registry repository](plugins/install.md#the-registry-repository).
