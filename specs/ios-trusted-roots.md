# Approved roots for managed iOS networks

Some managed networks issue HTTPS certificates from a private root that a fresh
iOS simulator does not trust. The administrator must independently approve that
root before CI can use it. A failed connection's certificate chain is evidence
for diagnosis, not an approved source of trust.

## Configure once

1. Obtain the root PEM certificates and their approved SHA256 fingerprints from
   the network administrator or an authenticated, managed host's trusted
   keychain. Verify their provenance independently of the failing HTTPS peer.
2. Add the protected Actions secrets `IOS_TRUSTED_ROOT_CERTIFICATES` and
   `IOS_TRUSTED_ROOT_SHA256` to the affected repositories, or as organization
   secrets restricted to those repositories. Repository overrides can select a
   different approved network. Never put private keys in either secret.
3. The certificate secret contains one to eight PEM root certificates, at most
   48 KiB. The fingerprint secret lists exactly one distinct SHA256 fingerprint
   per certificate, separated by newlines or commas. Plain hexadecimal and
   colon-separated byte pairs are accepted.
4. Call `ios-simulator.yml` with `secrets: inherit`, or explicitly pass both
   secrets. After every simulator erase and boot, CI validates the configuration
   and adds those roots to that simulator before launching the app.

Both values absent keeps standard trust. One missing value, an invalid or
expired certificate, a non-CA or non-self-signed certificate, a duplicate, extra
or mismatched fingerprint, and unexpected PEM/DER data fail before any import.
Validation reads no network endpoint and logs no certificates or fingerprints.

## Read-only host probes

An app's connectivity job can use the same action without a simulator UUID:

```yaml
- uses: workbench-soft/ci/actions/ios-trusted-root@main
  id: trust
  with:
    certificates: ${{ secrets.IOS_TRUSTED_ROOT_CERTIFICATES }}
    sha256: ${{ secrets.IOS_TRUSTED_ROOT_SHA256 }}
- name: Verify the live service
  env:
    CA_BUNDLE: ${{ steps.trust.outputs.ca_bundle }}
  shell: bash
  run: |
    ca=()
    if [ -n "$CA_BUNDLE" ]; then ca=(--cacert "$CA_BUNDLE"); fi
    /usr/bin/curl --fail --show-error --silent "${ca[@]}" https://service.example.com/health
```

The temporary bundle combines macOS's built-in public root store with only the
approved roots. Hostname and certificate verification remain enabled. An empty
configuration produces an empty `ca_bundle` output, so the probe uses its
ordinary system trust. OpenSSL probes can pass the same bundle with `-CAfile`.

The action never changes the Mac's system or login keychain. Temporary files are
private to the job and removed by its post step. Simulator roots disappear at
the next erase; a run with the secrets removed then returns to standard trust.
The action requires macOS only when configured, and the simulator input must be
an explicit UUID rather than `booted` or `all`.

## Validation and limits

Tests use synthetic public certificates whose private keys were destroyed.
They cover strict parsing, exact allowlist matching, validity dates, CA and
self-signature checks, malformed and extra material, command ordering, scoped
imports, default no-op behavior and cleanup boundaries. Tests do not import a
root into a real keychain. A configured native run is still required after an
administrator supplies the approved values; successful configuration alone is
not proof that the app's network flows pass.

Certificate rotation requires replacing the certificate bundle and allowlist
together. A stale or partial update fails visibly. No workflow bypasses TLS,
imports a root learned from a failing server, or skips Maestro to publish.

References: [Node X509Certificate](https://nodejs.org/docs/latest-v24.x/api/crypto.html#class-x509certificate),
[Apple simulator keychain command](https://developer.apple.com/documentation/xcode-release-notes/xcode-11_4-release-notes),
[Apple Keychain export](https://support.apple.com/guide/keychain-access/import-and-export-keychain-items-kyca35961/mac).
