---
type: reference
title: "Digest, key and signature primitives"
description: "Use the exact algorithm and byte representation required by the surrounding format."
package_version: "1.0.1"
---

# Digest, key and signature primitives

Use the exact algorithm and byte representation required by the surrounding format. These primitives operate on bytes. Document signing and its byte ranges are handled by signPdf.

[Usage guide](../../advanced/signatures.md) · [Import rules](../lookup.md)

## Runtime exports

### sha3_256

```text
// FIPS 202 SHA-3 and SHAKE256 implemented without runtime dependencies.
function sha3_256(data: Uint8Array): Uint8Array;
```

### sha3_384

```text
function sha3_384(data: Uint8Array): Uint8Array;
```

### sha3_512

```text
function sha3_512(data: Uint8Array): Uint8Array;
```

### shake256

```text
// FIPS 202 SHAKE256 with an explicit output length in bytes.
function shake256(data: Uint8Array, outputLength: number): Uint8Array;
```

### deriveEdDsaPublicKey

```text
function deriveEdDsaPublicKey(name: EdDsaCurveName, seed: Uint8Array): Uint8Array;
```

### signEdDsa

```text
function signEdDsa(name: EdDsaCurveName, seed: Uint8Array, message: Uint8Array): Uint8Array;
```

### verifyEdDsa

```text
function verifyEdDsa(name: EdDsaCurveName, publicKey: Uint8Array, message: Uint8Array, signature: Uint8Array): boolean;
```

### pbkdf2

```text
function pbkdf2(password: Uint8Array, salt: Uint8Array, iterationCount: number, keyLength: number, prf?: Pbkdf2Prf): Uint8Array;
```

### hmac

```text
function hmac(prf: Pbkdf2Prf, key: Uint8Array, data: Uint8Array): Uint8Array;
```

### decryptPkcs8PrivateKey

```text
// RFC 8018 PBES2 decryption for password-protected PKCS#8 private keys.
function decryptPkcs8PrivateKey(encryptedPrivateKeyInfo: Uint8Array, password: string | Uint8Array): Uint8Array;
```

## Type-only exports

### EdDsaCurveName

```text
// RFC 8032 Ed25519 and Ed448 primitives implemented with native BigInt.
type EdDsaCurveName = 'Ed25519' | 'Ed448';
```

### Pbkdf2Prf

```text
// RFC 8018 PBKDF2 and its standardized HMAC pseudorandom functions.
type Pbkdf2Prf = 'HMAC-SHA-1' | 'HMAC-SHA-224' | 'HMAC-SHA-256' | 'HMAC-SHA-384' | 'HMAC-SHA-512' | 'HMAC-SHA-512/224' | 'HMAC-SHA-512/256';
```
