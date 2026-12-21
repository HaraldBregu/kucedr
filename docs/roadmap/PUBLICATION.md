# 27. Publication on macOS and Windows

Part of the [Roadmap](README.md). Status: proposal, written 2026-12-04.

The licences, certificates and accounts Kucedr needs to publish a release that installs and updates
without warnings on macOS and Windows. It is the step-by-step plan behind signed builds
([Distribution](DISTRIBUTION.md), 6.1). Prices and rules below are from memory, not checked on
2026-12-04; confirm them at purchase.

## What exists today

- Releases go to GitHub Releases (`publish` in `electron-builder.json`), unsigned.
- macOS: `pkg`, `dmg` and `zip` for x64 and arm64, `hardenedRuntime: true`, `notarize: false`.
  Without an identity nothing is signed, so the entitlements are never applied and the app cannot
  update itself.
- Windows: `nsis` and `portable` for x64, `forceCodeSigning: false`,
  `signtoolOptions.publisherName: "Kucedr Project"`. electron-updater checks this name against the
  certificate, so it has to match the name on the certificate once one exists.
- No legal entity. Windows signing for an organisation needs one; the mission already says this
  work can start now.

## Features

| # | Feature | What the user gets | Builds on | Size |
| --- | --- | --- | --- | --- |
| 27.1 | Legal entity | A company name that appears as the publisher on both platforms | Needed by 27.4 and by an Apple organisation account (27.2); also by selling licences ([Payments](PAYMENTS.md), 9.6). Needs a D-U-N-S number for Apple | M, outside the code |
| 27.2 | Apple Developer Program | The account that issues the Developer ID certificates | Yearly fee (about 99 USD). An individual account works now; an organisation account shows the company name and needs 27.1 | S |
| 27.3 | Signed and notarised macOS builds | No Gatekeeper warning; updates install from the app; entitlements and hardened runtime applied | 27.2. A Developer ID Application certificate signs the `dmg` and `zip`, a Developer ID Installer certificate signs the `pkg`. Set `notarize: true` and notarise with an App Store Connect API key (`APPLE_API_KEY`, `APPLE_API_KEY_ID`, `APPLE_API_ISSUER`). Each release checked with `codesign --verify --deep --strict`, `spctl --assess` and `xcrun stapler validate` | M |
| 27.4 | Windows code signing | No "unknown publisher" prompt; the installer passes the publisher check and updates install | 27.1. Two routes: Azure Trusted Signing (monthly fee, no hardware token, electron-builder `azureSignOptions`; organisation validation wants a business with history) or an OV certificate on a hardware token or cloud HSM. EV no longer skips SmartScreen reputation, so OV or Trusted Signing is enough. Set `forceCodeSigning: true` and `publisherName` to the certificate's name. Checked with `signtool verify /pa` | M, paid |
| 27.5 | Signing in CI | Every release signed the same way, with no keys on a laptop | 27.3, 27.4. Secrets in GitHub Actions for `.github/workflows/pipeline.yml`; a release fails if signing or notarisation fails | S |
| 27.6 | SmartScreen reputation | The warning fades for new downloads | 27.4. Reputation builds with downloads of signed files; submit each new installer to Microsoft's file submission portal while it is new | S, ongoing |
| 27.7 | Microsoft Store listing | Install and update from the Store | 27.4 is not needed: the Store accepts the signed `nsis` installer as a Win32 listing, or signs an MSIX itself. Partner Center account (free for individuals since 2024). Needs the legal pages (6.4) and a privacy policy URL | M |
| 27.8 | Mac App Store | Install from the App Store | Not recommended now: the App Store requires App Sandbox, which blocks the terminal (`node-pty`), the bundled coding agents and computer use. Revisit only for a reduced edition | L |

## Order

1. 27.2 and 27.3 now, with an individual Apple account: macOS is the larger share and needs no company.
2. 27.1, then 27.4 and 27.5: Windows waits on the entity.
3. 27.6 and 27.7 after the first signed Windows release.
4. 27.8 only if a sandboxed edition is wanted.
