// Checks only this direct-issuer example. The fixture supplies the expected keys.
import assert from 'node:assert/strict'
import { createPublicKey, verify } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { code, decode, encode } from '@ipld/dag-cbor'
import { base58btc } from 'multiformats/bases/base58'
import { CID } from 'multiformats/cid'
import { sha256 } from 'multiformats/hashes/sha2'

const fixture = JSON.parse(readFileSync(new URL('./example.json', import.meta.url), 'utf8'))
const tag = 'ucan/inv@1.0.0-rc.1'

async function link(bytes) {
  return CID.createV1(code, await sha256.digest(bytes))
}

async function read(entry, issuer) {
  const bytes = new Uint8Array(Buffer.from(entry.bytes, 'base64'))
  const [signature, body] = decode(bytes)
  assert.deepEqual(encode([signature, body]), bytes)
  assert.equal((await link(bytes)).toString(), entry.cid)
  assert.deepEqual(Object.keys(body).sort(), ['h', tag])
  assert.equal(Buffer.from(body.h).toString('hex'), '3401ed01ed011371')

  assert(issuer.startsWith('did:key:'))
  const raw = base58btc.decode(issuer.slice('did:key:'.length))
  assert.equal(raw.length, 34)
  assert.deepEqual([...raw.slice(0, 2)], [0xed, 0x01])
  const x = Buffer.from(raw.slice(2)).toString('base64url')
  const key = createPublicKey({ format: 'jwk', key: { kty: 'OKP', crv: 'Ed25519', x } })
  assert(verify(null, encode(body), key, signature))

  const p = body[tag]
  assert.equal(p.iss, issuer)
  assert.equal(p.sub, issuer)
  assert.deepEqual(p.prf, [])
  assert(p.iat <= fixture.at && (p.exp === null || fixture.at < p.exp))
  return p
}

const a = await read(fixture.a, fixture.invoker)
const b = await read(fixture.b, fixture.invoker)
const receipt = await read(fixture.receipt, fixture.executor)
assert.notEqual(a.exp, b.exp)
assert.deepEqual({ ...a, exp: b.exp }, b)
assert.notEqual(fixture.a.cid, fixture.b.cid)
assert.equal(a.aud, fixture.executor)
assert.equal(a.cmd, '/example/echo')
assert.equal(receipt.cmd, '/ucan/assert/receipt')
assert(!Object.hasOwn(receipt, 'aud'))

const { ran, out } = receipt.args
assert.deepEqual(Object.keys(out), ['ok'])
assert.equal(out.ok.text, a.args.text)
for (const [name, request, entry, expected] of [
  ['A', a, fixture.a, true],
  ['B', b, fixture.b, false],
]) {
  const { sub, cmd, args, nonce } = request
  const task = await link(encode({ sub, cmd, args, nonce }))
  assert.equal(task.toString(), fixture.task)
  assert(ran.equals(task))
  const exact = out.ok.invocation.equals(CID.parse(entry.cid))
  assert.equal(exact, expected)
  console.log(name, 'matches task, exact invocation match =', exact)
}
