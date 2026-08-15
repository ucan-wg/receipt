# UCAN Receipt Specification
## Version 1.0.0-rc.1

## Editors
[Editors]: #editors

- [Brooklyn Zelenka], [Witchcraft Software]
- [Irakli Gozalishvili], [Protocol Labs]
- [Alan Shaw], [Filecoin Foundation]

## Authors
[Authors]: #authors

- [Brooklyn Zelenka], [Witchcraft Software]
- [Irakli Gozalishvili], [Protocol Labs]

# Dependencies
[Dependencies]: #dependencies

- [UCAN]
- [UCAN Delegation]
- [UCAN Invocation]

## Language
[Language]: #language

The key words "MUST", "MUST NOT", "REQUIRED", "SHALL", "SHALL NOT", "SHOULD", "SHOULD NOT", "RECOMMENDED", "NOT RECOMMENDED", "MAY", and "OPTIONAL" in this document are to be interpreted as described in [BCP 14] when, and only when, they appear in all capitals, as shown here.

# Abstract
[Abstract]: #abstract

A UCAN Receipt is a signed assertion by an [Executor] describing the [Result] of an executed [Task]. A Receipt is itself a [UCAN Invocation] of the `/ucan/assert/receipt` [Command], and thus inherits the envelope, signing, and proof machinery defined by the UCAN Invocation specification.

# Introduction
[Introduction]: #introduction

[UCAN Invocation] defines how to request that a [Task] be run. It deliberately says nothing about how the party that ran the Task reports what happened. That is the role of a Receipt: a signed commitment by the [Executor] to the [Result] of a Task, addressable and verifiable by anyone that holds it.

Rather than defining a new token type, a Receipt is expressed as an Invocation of a well-known Command. This has several benefits:

- Receipts reuse the [UCAN Envelope], signature, and validation rules of Invocations with no new machinery
- Receipts are content addressed, and can be stored, indexed, and gossiped like any other UCAN token
- The authority model is uniform: a Receipt is "the Executor exercising its own authority to state a fact"

## Assertions
[Assertions]: #assertions

The `/ucan/assert` Command namespace is reserved for assertions: statements of fact signed by the [Subject] they are about. An assertion is not a request to perform work; executing an assertion Invocation is a no-op. Anything MAY be asserted — content claims, location commitments, facts about the world — and each well-known assertion type is distinguished nominally by a Command under the `/ucan/assert/` namespace.

A Receipt is the assertion that a particular [Task] ran and produced a particular [Result]. It is identified by the Command `/ucan/assert/receipt`.

# Concepts
[Concepts]: #concepts

## Roles
[Roles]: #roles

A Receipt reuses the Invocation payload, but the roles the fields play differ:

| UCAN Field | Invocation                                           | Receipt                                                  |
|------------|------------------------------------------------------|----------------------------------------------------------|
| `iss`      | Invoker: request task (active)                       | [Executor] (or its delegate): assert the [Result]        |
| `sub`      | Executor: perform task (default)                     | [Executor]: the authority the assertion is rooted in     |
| `aud`      | Executor: perform task (if different from [Subject]) | Omitted: implicitly the [Executor]                       |

### Executor
[Executor]: #executor

The Executor is the agent that performed the [Task] that the Receipt describes. The Executor is the [Subject] of the Receipt, and — directly or via delegation — its Issuer. A Receipt is thus rooted in the Executor's own authority: anyone holding the Receipt can verify that the Executor (and no one else) asserted the described state.

## Components
[Components]: #components

### Task
[Task]: #task

A [Task][Invocation Task] is the subset of Invocation fields that uniquely determine the work to be performed: the [Subject], [Command], [Arguments][Invocation Arguments], and nonce, per the [UCAN Invocation] specification. A Receipt references the Task it describes by the Task's CID.

### Result
[Result]: #result

A [Result] is the output of a [Task]: either success (`ok`) or failure (`error`).

## Life Cycle
[Life Cycle]: #life-cycle

``` mermaid
erDiagram
    Delegation }o--|{ Invocation: proves
    Invocation }|--|| Task: requests
    Task ||--o{ Receipt: "asserted by"
    Receipt ||--|| Result: contains
    Receipt |o--o{ Invocation: "enqueues (cause)"
```

``` mermaid
sequenceDiagram
    actor Invoker
    actor Executor

    autonumber

    Invoker ->> Executor: Invoke!(Task)
    Note over Executor: Executor runs the Task
    Executor -->> Invoker: Receipt(Task ID, Result)
```

# Format
[Format]: #format

## Envelope
[Envelope]: #envelope

A Receipt is an Invocation, and MUST use the [UCAN Envelope] with the [UCAN Invocation] payload tag `ucan/inv@1.0.0-rc.1`. There is no Receipt-specific envelope tag. A Receipt MUST be a valid Invocation per the [UCAN Invocation] specification; the sections below only add constraints.

## Receipt Payload
[Receipt Payload]: #receipt-payload

| Field   | Type                       | Required | Receipt Constraint                                                            |
|---------|----------------------------|----------|-------------------------------------------------------------------------------|
| `iss`   | `DID`                      | Yes      | MUST be the [Executor], or a delegate authorized by the Executor (see [Proofs]) |
| `sub`   | `DID`                      | Yes      | MUST be the [Executor]                                                        |
| `aud`   | `DID`                      | No       | MUST be omitted                                                               |
| `cmd`   | `String`                   | Yes      | MUST be `/ucan/assert/receipt`                                                |
| `args`  | `{String : Any}`           | Yes      | MUST conform to the [Arguments] schema below                                  |
| `prf`   | `[&Delegation]`            | Yes      | See [Proofs]                                                                  |
| `meta`  | `{String : Any}`           | No       | Arbitrary [Metadata]                                                          |
| `nonce` | `Bytes`                    | Yes      | A unique, random nonce                                                        |
| `exp`   | `Integer \| null`[^js-num] | Yes      | See [Expiration]                                                              |
| `iat`   | `Integer`[^js-num]         | No       | The timestamp at which the Receipt was issued                                 |
| `cause` | `&Receipt`                 | No       | MAY be set, per [UCAN Invocation]                                             |

[^js-num]: JavaScript has a single numeric type ([`Number`][JS Number]) for both integers and floats. This representation is defined as a [IEEE-754] double-precision floating point number, which has a 53-bit significand.

### Issuer
[Issuer]: #issuer

The `iss` field MUST be the DID of the [Executor] of the Task, or of a delegate authorized by the Executor to issue Receipts on its behalf. This DID MUST prove the signature over the payload included in the envelope.

### Subject
[Subject]: #subject

The `sub` field MUST be the DID of the [Executor]. As with any assertion, the Subject is the authority the statement is rooted in: a Receipt is the Executor speaking about its own execution of the Task.

### Audience
[Audience]: #audience

The `aud` field MUST be omitted. Per [UCAN Invocation], an omitted `aud` is implicitly equal to `sub` — the Receipt is self-addressed to the [Executor]. A Receipt is not directed at any particular recipient: it is a portable fact that anyone MAY hold and verify.

### Proofs
[Proofs]: #proofs

When the `iss` and `sub` fields are equal (the Executor issues its own Receipt), the `prf` field MUST be an empty array.

When the `iss` field differs from `sub`, the `prf` field MUST contain a valid [UCAN Delegation] chain — per the [UCAN Invocation] proof rules — from the [Executor] (`sub`) to the Issuer, authorizing the Issuer to issue this Receipt (i.e. covering the `/ucan/assert/receipt` Command, or a parent namespace of it).

### Expiration
[Expiration]: #expiration

The REQUIRED nullable `exp` field denotes the time until which the [Executor] commits to uphold the issued assertion.

Receipts for permanent facts — such as the result of a pure computation — SHOULD set `exp` to `null`, meaning the assertion never expires. When the asserted [Result] is impermanent (for example, referencing state that may be garbage collected), the `exp` field MUST be set to a timestamp reflecting the time-to-live of the assertion.

Note that this differs from the intent of `exp` on an ordinary Invocation (a request timeout): on a Receipt it is the validity window of the assertion itself.

### Metadata
[Metadata]: #metadata

The OPTIONAL `meta` field MAY be used to include additional data about the Receipt, such as tags, commentary, or trace information. Metadata is signed but carries no authority, and MUST NOT affect the interpretation of the [Result].

## Arguments
[Arguments]: #arguments

The `args` field of a Receipt MUST conform to the following schema:

| Field | Type     | Required | Description                                     |
|-------|----------|----------|--------------------------------------------------|
| `ran` | `&Task`  | Yes      | The CID of the executed [Task]                   |
| `out` | `Result` | Yes      | The attested [Result] of executing the Task      |

### Ran
[Ran]: #ran

The `ran` field MUST be set to the CID of the executed [Task][Invocation Task] that this Receipt is about. Note that this is the Task CID — derived from the [Subject], [Command], [Arguments][Invocation Arguments], and nonce as defined in [UCAN Invocation] — not the CID of the Invocation envelope. Referencing the Task allows a single Receipt to memoize every Invocation of the same work.

### Out
[Out]: #out

The `out` field MUST be set to the [Result] of the Task, and MUST conform to the following [IPLD] union, keyed by exactly one of `ok` or `error`:

``` ipldsch
type Result union {
  | any "ok"    # Success
  | any "error" # Failure
} representation keyed
```

#### Success
[Success]: #success

The `ok` branch MUST contain the value returned from a successful [Task]. The exact shape of the returned data is defined by the Task's [Command], and is left undefined by this specification to allow for flexibility in various Task types.

``` json
{ "ok": { "messageId": "3sELuXpO6uQnMv8x" } }
```

Note that the `ok` value MAY contain one or more [UCAN Promise]s. This allows a Task to spawn sub-tasks: the [Executor] issues a Receipt immediately, with the promised portions of the value awaiting the sub-tasks' own Receipts. The sub-tasks then complete asynchronously, without blocking the parent Task or its dependents.

#### Failure
[Failure]: #failure

The `error` branch MAY contain detail about why execution failed. It is left undefined by this specification to allow Task types to standardize the error data that makes sense in their contexts.

``` json
{ "error": { "message": "service temporarily unavailable" } }
```

## IPLD Schema
[IPLD Schema]: #ipld-schema

``` ipldsch
# A Receipt is a UCAN Invocation of /ucan/assert/receipt
type Receipt struct {
  s Signature
  p SigPayload
} representation tuple

type SigPayload struct {
  h VarsigHeader
  payload ReceiptPayload (rename "ucan/inv@1.0.0-rc.1")
}

type ReceiptPayload struct {
  iss   DID
  sub   DID                       # MUST be the Executor
  cmd   String                    # MUST be "/ucan/assert/receipt"
  args  ReceiptArguments
  prf   [&Delegation]
  meta  optional {String : Any}
  nonce Bytes
  exp   nullable Int
  iat   optional Int
}

type ReceiptArguments struct {
  ran &Task
  out Result
}

type Result union {
  | any "ok"    # Success
  | any "error" # Failure
} representation keyed

type DID String
```

# Receipts and Promises
[Receipts and Promises]: #receipts-and-promises

Receipts are the resolution mechanism for [UCAN Promise]: a promise embedded in an Invocation's arguments selects a branch (`ok` or `error`) of the [Result] that a Receipt attests for an awaited [Task]. An Invocation that was enqueued as a consequence of a Receipt SHOULD reference that Receipt in its `cause` field.

Note that issuing a Receipt cedes control to the runtime, which decides when and whether any awaiting Invocations are run.

# Validation
[Validation]: #validation

In addition to validating the token as an Invocation per the [UCAN Invocation] specification, a validator MUST check that:

- The `cmd` field is `/ucan/assert/receipt`
- The `iss` field is equal to `sub`, or `prf` contains a valid Delegation chain from `sub` to `iss` per [Proofs]
- The `aud` field is absent
- The `args` field conforms to the [Arguments] schema
- The current time is earlier than `exp` (unless `exp` is `null`)

# Examples
[Examples]: #examples

## Task Invocation

The Invocation below requests that the Executor (`did:key:z6Mktg...bzNA`) send a message. Its [Task][Invocation Task] — the CID over the `sub`, `cmd`, `args`, and `nonce` fields — is `bafyreihtpantulajob2gh2qtszkvnlkvvmfn2whxgxaepews6h2pzdmv4y`.

``` js
// DAG-JSON
[
  {"/": {"bytes": "BQet142JnGz+Q+Kd/9jRk4rFz1/PaQKJwbP+SkffB9Wk1Oi+vhhrW4aM6gl2nVWLJe4Fo9mkZ5qdLIgVEw3nBQ"}},
  {
    "h": {"/": {"bytes": "NAHtAe0BE3E"}},
    "ucan/inv@1.0.0-rc.1": {
      "args": {
        "body": "world",
        "from": "mailto:alice@example.com",
        "subject": "hello",
        "to": "bob@example.com"
      },
      "cmd": "/msg/send",
      "exp": 1786800300,
      "iat": 1786800000,
      "iss": "did:key:z6MkosY1vGEadY6H6Ccq4MRLmbt9Dp4n3oiMEBaGWpZecQV6",
      "nonce": {"/": {"bytes": "jD+iGVTgdxsC3UaabiGzXw"}},
      "prf": [],
      "sub": "did:key:z6MktguZhdZ4EVjaUyB4gdSwj3tMWxhjoZbsHx4gCzHkbzNA"
    }
  }
]
```

## Success Receipt

The Executor asserts that the Task above succeeded. The message was sent, which cannot be undone, so the assertion is permanent (`exp: null`). Note that `iss` and `sub` are both the Executor, `aud` is absent, and `prf` is empty.

``` js
// DAG-JSON
[
  {"/": {"bytes": "x5hoHu8x+D+D3ksJ6DuJBvkKLNbmF6KHbEJ17jwYnGzuyFjPssrCjVaAMAas2eJn56Rc+J853z153cQZYtM9Bw"}},
  {
    "h": {"/": {"bytes": "NAHtAe0BE3E"}},
    "ucan/inv@1.0.0-rc.1": {
      "args": {
        "out": {
          "ok": {"messageId": "3sELuXpO6uQnMv8x"}
        },
        "ran": {"/": "bafyreihtpantulajob2gh2qtszkvnlkvvmfn2whxgxaepews6h2pzdmv4y"}
      },
      "cmd": "/ucan/assert/receipt",
      "exp": null,
      "iat": 1786800001,
      "iss": "did:key:z6MktguZhdZ4EVjaUyB4gdSwj3tMWxhjoZbsHx4gCzHkbzNA",
      "nonce": {"/": {"bytes": "H5tO0jNgqAV87hJIkb0Dpw"}},
      "prf": [],
      "sub": "did:key:z6MktguZhdZ4EVjaUyB4gdSwj3tMWxhjoZbsHx4gCzHkbzNA"
    }
  }
]
```

## Failure Receipt

The Executor asserts that the same Task failed. The failure is transient, so the Executor only commits to the assertion for an hour (`exp: 1786803600`).

``` js
// DAG-JSON
[
  {"/": {"bytes": "afDia9hDiFqMsdXZWufw0mHHNXa45hST/T8UDIYgxbLD3K76y7OTl4iGMlqS1MfIHPXLGy8dY09u778Quwa+CQ"}},
  {
    "h": {"/": {"bytes": "NAHtAe0BE3E"}},
    "ucan/inv@1.0.0-rc.1": {
      "args": {
        "out": {
          "error": {"message": "service temporarily unavailable"}
        },
        "ran": {"/": "bafyreihtpantulajob2gh2qtszkvnlkvvmfn2whxgxaepews6h2pzdmv4y"}
      },
      "cmd": "/ucan/assert/receipt",
      "exp": 1786803600,
      "iat": 1786800001,
      "iss": "did:key:z6MktguZhdZ4EVjaUyB4gdSwj3tMWxhjoZbsHx4gCzHkbzNA",
      "nonce": {"/": {"bytes": "H5tO0jNgqAV87hJIkb0Dpw"}},
      "prf": [],
      "sub": "did:key:z6MktguZhdZ4EVjaUyB4gdSwj3tMWxhjoZbsHx4gCzHkbzNA"
    }
  }
]
```

<!-- External Links -->

[Alan Shaw]: https://github.com/alanshaw
[BCP 14]: https://www.rfc-editor.org/info/bcp14
[Brooklyn Zelenka]: https://github.com/expede/
[Command]: https://github.com/ucan-wg/spec#command
[DAG-CBOR]: https://ipld.io/specs/codecs/dag-cbor/spec/
[Filecoin Foundation]: https://fil.org/
[IEEE-754]: https://ieeexplore.ieee.org/document/8766229
[IPLD]: https://ipld.io/
[Invocation Arguments]: https://github.com/ucan-wg/invocation#arguments
[Invocation Task]: https://github.com/ucan-wg/invocation#task
[Irakli Gozalishvili]: https://github.com/Gozala
[JS Number]: https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Number
[Protocol Labs]: https://protocol.ai/
[UCAN]: https://github.com/ucan-wg/spec
[UCAN Delegation]: https://github.com/ucan-wg/delegation
[UCAN Envelope]: https://github.com/ucan-wg/spec#envelope
[UCAN Invocation]: https://github.com/ucan-wg/invocation
[UCAN Promise]: https://github.com/ucan-wg/promise
[Varsig]: https://github.com/ChainAgnostic/varsig/
[Witchcraft Software]: https://github.com/expede
