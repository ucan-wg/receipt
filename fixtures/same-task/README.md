# One Task, two signed Invocations

This non-normative example follows the [Receipt draft in PR #2](https://github.com/ucan-wg/receipt/pull/2)
at `c78f580`. It separates two questions a verifier can ask about a Receipt.

| Signed request | Does `args.ran` match the Task? | Does this example's result name this exact request? |
| --- | --- | --- |
| A | Yes | Yes |
| B | Yes | No |

A and B have identical payloads except for `exp`. Both are valid at the fixture's
fixed Unix time. They share the same `{sub, cmd, args, nonce}` and therefore the
same Task CID. Each signed envelope has a different CID.

The example command `/example/echo` returns the text and a link to the signed
Invocation that triggered execution. Its `args.out.ok.invocation` link names A.
B can reuse the Task result, but a caller requiring evidence that B triggered
execution would reject that attribution. This field belongs only to the example
command. The Receipt draft leaves the result shape to each command.

## Reproduce

[example.json](example.json) contains test identities, the verification time,
the expected Task CID and three signed envelopes. Each `bytes` field is standard
base64 over DAG-CBOR. Each `cid` identifies those bytes using CIDv1, DAG-CBOR
and SHA-256.

From the repository root with Node.js 22 or newer, run the following in a
disposable checkout.

```sh
cd fixtures/same-task
npm install --no-save --package-lock=false --ignore-scripts --no-audit --no-fund @ipld/dag-cbor@11.0.0 multiformats@14.0.8
node verify.mjs
```

The [example verifier](verify.mjs) checks the three Ed25519 signatures, envelope
CIDs, time windows and both comparisons offline. It assumes the supplied test
identities and checks only the direct-issuer case shown here.

```text
A matches task, exact invocation match = true
B matches task, exact invocation match = false
```
