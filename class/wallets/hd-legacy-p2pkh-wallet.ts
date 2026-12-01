import BIP32Factory, { BIP32Interface } from 'bip32';
import { Psbt, payments } from 'bitcoinjs-lib';
import { CoinSelectReturnInput } from 'coinselect';

import * as BlueElectrum from '../../blue_modules/BlueElectrum';
import { CHESSCOIN } from '../../blue_modules/chesscoin';
import { buildAndSignChessP2PKHTx } from '../../blue_modules/chesscoin-tx';
import ecc from '../../blue_modules/noble_ecc';
import { AbstractHDElectrumWallet } from './abstract-hd-electrum-wallet';
import { hexToUint8Array } from '../../blue_modules/uint8array-extras';
import { CreateTransactionResult, CreateTransactionTarget, CreateTransactionUtxo } from './types';

const bip32 = BIP32Factory(ecc);

/**
 * HD Wallet (BIP39).
 * In particular, BIP44 (P2PKH legacy addressess)
 * @see https://github.com/bitcoin/bips/blob/master/bip-0044.mediawiki
 */
export class HDLegacyP2PKHWallet extends AbstractHDElectrumWallet {
  static readonly type = 'HDlegacyP2PKH';
  static readonly typeReadable = 'HD Legacy (BIP44 P2PKH)';
  // @ts-ignore: override
  public readonly type = HDLegacyP2PKHWallet.type;
  // @ts-ignore: override
  public readonly typeReadable = HDLegacyP2PKHWallet.typeReadable;
  static readonly derivationPath = "m/44'/0'/0'";

  allowSend() {
    return true;
  }

  allowCosignPsbt() {
    return true;
  }

  allowSignVerifyMessage() {
    return true;
  }

  allowMasterFingerprint() {
    return true;
  }

  allowXpub() {
    return true;
  }

  allowBIP47() {
    return true;
  }

  getXpub() {
    if (this._xpub) {
      return this._xpub; // cache hit
    }
    const seed = this._getSeed();
    const root = bip32.fromSeed(seed);

    const path = this.getDerivationPath();
    if (!path) {
      throw new Error('Internal error: no path');
    }
    const child = root.derivePath(path).neutered();
    this._xpub = child.toBase58();

    return this._xpub;
  }

  _hdNodeToAddress(hdNode: BIP32Interface): string {
    return this._nodeToLegacyAddress(hdNode);
  }

  /**
   * ChessCoin uses legacy P2PKH addresses that start with "C" (pubKeyHash 0x1c).
   * We override external/internal address derivation directly here — instead of
   * relying on the parent class's generic helper — so that this wallet ALWAYS
   * produces ChessCoin "C..." addresses regardless of the base class version.
   * Without the CHESSCOIN network, bitcoinjs derives Bitcoin "1..." addresses,
   * which then fail on the ChessCoin network with "... has no matching Script".
   */
  _getExternalAddressByIndex(index: number): string {
    index = index * 1; // cast to int
    if (this.external_addresses_cache[index]) return this.external_addresses_cache[index]; // cache hit

    const node = bip32.fromBase58(this.getXpub());
    const address = payments.p2pkh({
      pubkey: node.derive(0).derive(index).publicKey,
      network: CHESSCOIN,
    }).address;
    if (!address) {
      throw new Error('Internal error: no address in _getExternalAddressByIndex');
    }

    return (this.external_addresses_cache[index] = address);
  }

  _getInternalAddressByIndex(index: number): string {
    index = index * 1; // cast to int
    if (this.internal_addresses_cache[index]) return this.internal_addresses_cache[index]; // cache hit

    const node = bip32.fromBase58(this.getXpub());
    const address = payments.p2pkh({
      pubkey: node.derive(1).derive(index).publicKey,
      network: CHESSCOIN,
    }).address;
    if (!address) {
      throw new Error('Internal error: no address in _getInternalAddressByIndex');
    }

    return (this.internal_addresses_cache[index] = address);
  }

  /**
   * ChessCoin transactions carry an extra `nTime` field that bitcoinjs cannot build,
   * sign, or parse. So instead of the bitcoinjs PSBT path (which throws
   * "Cannot read slice out of bounds"), we build and sign the ChessCoin transaction
   * ourselves. Legacy P2PKH signing only needs each input's own address, so no
   * previous-transaction parsing is required.
   */
  createTransaction(
    utxos: CreateTransactionUtxo[],
    targets: CreateTransactionTarget[],
    feeRate: number,
    changeAddress: string,
    sequence: number = AbstractHDElectrumWallet.defaultRBFSequence,
    skipSigning = false,
    masterFingerprint: number = 0,
  ): CreateTransactionResult {
    if (targets.length === 0) throw new Error('No destination provided');

    // ChessCoin's network-minimum fee is enforced centrally inside coinselect()
    // (see legacy-wallet.ts): the returned `fee` already meets the daemon's
    // MIN_RELAY_TX_FEE and the change output is already adjusted to match. So the fee
    // here is identical to what the Send screen shows — no separate handling needed.
    const { inputs, outputs, fee } = this.coinselect(utxos, targets, feeRate);
    if (!inputs || inputs.length === 0) {
      throw new Error('Not enough funds to cover the amount and the ChessCoin network fee.');
    }

    // A ChessCoin transaction can't be represented as a bitcoinjs PSBT; this empty
    // one only satisfies the return type / unused hardware-wallet callers.
    const psbt = new Psbt({ network: CHESSCOIN });

    if (skipSigning) {
      // fee estimation only — do not build/parse a transaction
      return { tx: undefined, inputs, outputs, fee, psbt };
    }

    const chessInputs = inputs.map(i => ({
      txid: i.txid,
      vout: i.vout,
      address: String(i.address),
      wif: this._getWifForAddress(String(i.address)),
    }));

    const chessOutputs = outputs.map(o => {
      // change output (no address, no explicit script)
      if (!o.address && !o.script?.hex) {
        return { address: changeAddress, value: Number(o.value) };
      }
      if (o.script?.hex) {
        return { script: hexToUint8Array(o.script.hex), value: Number(o.value) };
      }
      return { address: String(o.address), value: Number(o.value) };
    });

    // The change output that coinselect returns has no `address` field. The Send/Confirm
    // screens identify (and hide) the change output by matching its address against the
    // change address, so we must stamp the change address onto the returned outputs —
    // otherwise the change is shown as a second "recipient" and wrongly added to the
    // amount sent (e.g. "1 of 2" and 999.9999 instead of 10).
    const outputsWithChange = outputs.map(o =>
      !o.address && !o.script?.hex ? { ...o, address: changeAddress } : o,
    );

    const { hex, txid } = buildAndSignChessP2PKHTx(chessInputs, chessOutputs);
    const size = Math.ceil(hex.length / 2);

    // Minimal Transaction-like object: the send flow only calls toHex() and getId().
    const tx = {
      toHex: () => hex,
      getId: () => txid,
      getHash: () => hexToUint8Array(txid).slice().reverse(),
      ins: inputs,
      outs: outputsWithChange,
      byteLength: () => size,
      virtualSize: () => size,
      weight: () => size * 4,
    } as unknown as CreateTransactionResult['tx'];

    return { tx, inputs, outputs: outputsWithChange, fee, psbt };
  }

  async fetchUtxo(): Promise<void> {
    await super.fetchUtxo();
    // now we need to fetch txhash for each input as required by PSBT
    const utxos = this.getUtxo();
    const txhexes = await BlueElectrum.multiGetTransactionByTxid(
      utxos.map(x => x.txid),
      false,
    );

    for (const u of utxos) {
      if (txhexes[u.txid]) u.txhex = txhexes[u.txid];
    }
  }

  _addPsbtInput(psbt: Psbt, input: CoinSelectReturnInput, sequence: number, masterFingerprintBuffer: Uint8Array) {
    if (!input.address) {
      throw new Error('Internal error: no address on Utxo during _addPsbtInput()');
    }
    const pubkey = this._getPubkeyByAddress(input.address);
    const path = this._getDerivationPathByAddress(input.address);
    if (!pubkey || !path) {
      throw new Error('Internal error: pubkey or path are invalid');
    }

    if (!input.txhex) throw new Error('UTXO is missing txhex of the input, which is required by PSBT for non-segwit input');

    psbt.addInput({
      hash: input.txid,
      index: input.vout,
      sequence,
      bip32Derivation: [
        {
          masterFingerprint: masterFingerprintBuffer,
          path,
          pubkey,
        },
      ],
      // non-segwit inputs now require passing the whole previous tx as Buffer
      nonWitnessUtxo: hexToUint8Array(input.txhex),
    });

    return psbt;
  }

  allowSilentPaymentSend(): boolean {
    return true;
  }
}
