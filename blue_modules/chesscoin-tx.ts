// ChessCoin transaction builder.
//
// ChessCoin (a Peercoin/Novacoin-style chain) serializes transactions as:
//     nVersion(4) | nTime(4) | vin | vout | nLockTime(4)
// The extra `nTime` timestamp field does not exist in Bitcoin, so bitcoinjs-lib
// cannot build, sign, or parse ChessCoin transactions (it throws "Cannot read
// slice out of bounds"). This module builds and signs legacy P2PKH ChessCoin
// transactions with the correct byte layout.
//
// Legacy P2PKH signing only needs each input's previous scriptPubKey (which is
// simply the P2PKH script of the input's own address) — NOT the full previous
// transaction — so we never have to parse a ChessCoin transaction here.
import * as bitcoin from 'bitcoinjs-lib';
import { ECPairFactory } from 'ecpair';

import { CHESSCOIN } from './chesscoin';
import ecc from './noble_ecc';
import { hexToUint8Array, uint8ArrayToHex } from './uint8array-extras';

const ECPair = ECPairFactory(ecc);
const SIGHASH_ALL = 0x01;
const CHESS_TX_VERSION = 1;

class ByteWriter {
  private parts: Uint8Array[] = [];

  u8(n: number): this {
    this.parts.push(Uint8Array.of(n & 0xff));
    return this;
  }

  u32(n: number): this {
    const b = new Uint8Array(4);
    new DataView(b.buffer).setUint32(0, n >>> 0, true);
    this.parts.push(b);
    return this;
  }

  u64(n: number): this {
    const b = new Uint8Array(8);
    new DataView(b.buffer).setBigUint64(0, BigInt(Math.round(n)), true);
    this.parts.push(b);
    return this;
  }

  varint(n: number): this {
    if (n < 0xfd) return this.u8(n);
    if (n <= 0xffff) {
      this.u8(0xfd);
      const b = new Uint8Array(2);
      new DataView(b.buffer).setUint16(0, n, true);
      this.parts.push(b);
      return this;
    }
    if (n <= 0xffffffff) {
      this.u8(0xfe);
      return this.u32(n);
    }
    this.u8(0xff);
    return this.u64(n);
  }

  bytes(u: Uint8Array): this {
    this.parts.push(u);
    return this;
  }

  varSlice(u: Uint8Array): this {
    this.varint(u.length);
    return this.bytes(u);
  }

  concat(): Uint8Array {
    const total = this.parts.reduce((a, p) => a + p.length, 0);
    const out = new Uint8Array(total);
    let o = 0;
    for (const p of this.parts) {
      out.set(p, o);
      o += p.length;
    }
    return out;
  }
}

const reverse = (u: Uint8Array): Uint8Array => u.slice().reverse();

interface ChessTxInput {
  txid: string;
  vout: number;
  address: string;
  wif: string;
}

interface ChessTxOutputRequest {
  address?: string;
  script?: Uint8Array;
  value: number; // in the smallest unit (like satoshis)
}

interface SerializedInput {
  hash: Uint8Array; // 32 bytes, little-endian (reversed txid)
  index: number;
  script: Uint8Array;
  sequence: number;
}

interface SerializedOutput {
  value: number;
  script: Uint8Array;
}

const serialize = (
  version: number,
  nTime: number,
  ins: SerializedInput[],
  outs: SerializedOutput[],
  locktime: number,
): Uint8Array => {
  const w = new ByteWriter();
  w.u32(version);
  w.u32(nTime); // <-- ChessCoin-specific timestamp field
  w.varint(ins.length);
  for (const i of ins) {
    w.bytes(i.hash);
    w.u32(i.index);
    w.varSlice(i.script);
    w.u32(i.sequence);
  }
  w.varint(outs.length);
  for (const o of outs) {
    w.u64(o.value);
    w.varSlice(o.script);
  }
  w.u32(locktime);
  return w.concat();
};

/**
 * Builds and signs a legacy P2PKH ChessCoin transaction.
 * @returns the fully-signed raw transaction hex and its txid.
 */
export function buildAndSignChessP2PKHTx(
  inputs: ChessTxInput[],
  outputs: ChessTxOutputRequest[],
): { hex: string; txid: string } {
  if (inputs.length === 0) throw new Error('ChessCoin tx: no inputs');
  if (outputs.length === 0) throw new Error('ChessCoin tx: no outputs');

  const nTime = Math.floor(Date.now() / 1000);
  const locktime = 0;
  const EMPTY = new Uint8Array(0);

  const prevScripts = inputs.map(i => bitcoin.address.toOutputScript(i.address, CHESSCOIN));
  const keyPairs = inputs.map(i => ECPair.fromWIF(i.wif));

  const outs: SerializedOutput[] = outputs.map(o => ({
    value: o.value,
    script: o.script ?? bitcoin.address.toOutputScript(o.address as string, CHESSCOIN),
  }));

  const baseIns: SerializedInput[] = inputs.map(i => ({
    hash: reverse(hexToUint8Array(i.txid)),
    index: i.vout,
    script: EMPTY,
    sequence: 0xffffffff,
  }));

  // sign each input with the legacy sighash (tx serialized WITH nTime)
  const scriptSigs: Uint8Array[] = [];
  for (let i = 0; i < inputs.length; i++) {
    const sighashIns = baseIns.map((x, idx) => ({ ...x, script: idx === i ? prevScripts[i] : EMPTY }));
    const preimageWriter = new ByteWriter();
    preimageWriter.bytes(serialize(CHESS_TX_VERSION, nTime, sighashIns, outs, locktime));
    preimageWriter.u32(SIGHASH_ALL);
    const sighash = bitcoin.crypto.hash256(preimageWriter.concat());

    const signature = keyPairs[i].sign(sighash); // 64-byte, low-S
    const derSig = bitcoin.script.signature.encode(signature, SIGHASH_ALL);
    scriptSigs[i] = bitcoin.script.compile([derSig, keyPairs[i].publicKey]);
  }

  const finalIns = baseIns.map((x, idx) => ({ ...x, script: scriptSigs[idx] }));
  const raw = serialize(CHESS_TX_VERSION, nTime, finalIns, outs, locktime);
  const txid = uint8ArrayToHex(reverse(bitcoin.crypto.hash256(raw)));
  return { hex: uint8ArrayToHex(raw), txid };
}

/**
 * Computes the txid of a ChessCoin transaction hex WITHOUT parsing it (the txid
 * is just the reversed double-SHA256 of the whole serialized transaction). Used
 * where bitcoinjs's `Transaction.fromHex(...).getId()` would throw on the nTime
 * field.
 */
export function chessTxIdFromHex(hex: string): string {
  return uint8ArrayToHex(reverse(bitcoin.crypto.hash256(hexToUint8Array(hex))));
}
