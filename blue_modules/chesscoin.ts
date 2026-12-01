// ChessCoin 032 network parameters.
//
// ChessCoin is a Bitcoin-derived chain that differs only in its base58 version
// bytes. Standard bitcoinjs-lib defaults to Bitcoin's bytes (pubKeyHash 0x00 ->
// addresses starting with "1"), which is why the app derived "1..." addresses
// that did not match the ChessCoin network's "C..." addresses. These values come
// straight from the ChessCoin daemon source (src/base58.h):
//
//   PUBKEY_ADDRESS = 28   (0x1c)  -> legacy addresses start with "C"
//   SCRIPT_ADDRESS = 85   (0x55)
//   PRIVKEY        = 156  (0x9c)  = 128 + PUBKEY_ADDRESS
//
// bip32 xpub/xprv version bytes do not affect address encoding (addresses depend
// only on pubKeyHash), so the standard Bitcoin values are kept for HD derivation
// compatibility. ChessCoin 032 has no segwit, so `bech32` is a placeholder that
// is never used by the legacy P2PKH wallets.
import { networks } from 'bitcoinjs-lib';

export const CHESSCOIN: networks.Network = {
  messagePrefix: '\x18ChessCoin Signed Message:\n',
  bech32: 'cc',
  bip32: {
    public: 0x0488b21e,
    private: 0x0488ade4,
  },
  pubKeyHash: 0x1c, // 28
  scriptHash: 0x55, // 85
  wif: 0x9c, // 156
};
