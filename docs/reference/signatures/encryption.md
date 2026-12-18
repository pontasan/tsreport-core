---
type: reference
title: "Password and recipient encryption"
description: "Choose the password or recipient path at export."
package_version: "1.0.1"
---

# Password and recipient encryption

Choose the password or recipient path at export. Provide the corresponding credentials when reading. Keep cleartext credentials out of templates and diagnostics.

[Usage guide](../../advanced/signatures.md) · [Import rules](../lookup.md)

## Runtime exports

### recoverPubSecFileKey

```text
function recoverPubSecFileKey(recipients: Uint8Array[], credential: PubSecCredential, keyLengthBytes: number, useSha256: boolean, encryptMetadata: boolean): Uint8Array;
```

### createPubSecEncryptionContext

```text
// Creates an Adobe.PubSec encryption context for PDF output.
function createPubSecEncryptionContext(options: PdfPubSecEncryptionOptions): EncryptionContext;
```

## Type-only exports

### PubSecCredential

```text
interface PubSecCredential {
  /** Recipient X.509 certificate, DER-encoded */
  certificate: Uint8Array;
  /** Recipient private key, DER-encoded as PKCS#8, PKCS#1, or SEC1 ECPrivateKey. */
  privateKey: Uint8Array;
  /** Password for an RFC 8018 PBES2-encrypted PKCS#8 private key. */
  privateKeyPassword?: string | Uint8Array;
}
```

### PdfPubSecRecipient

```text
interface PdfPubSecRecipient {
  /** X.509 recipient certificate, DER encoded. RSA and named-curve EC keys are supported. */
  certificate: Uint8Array;
  /** Permissions carried in this recipient's CMS envelope. */
  permissions?: PdfPermissions;
  /** ECDH envelope parameters. Valid only for an EC recipient certificate. */
  keyAgreement?: PdfPubSecKeyAgreementOptions;
  /** CMS recipient identifier form. Defaults to issuerAndSerialNumber. */
  recipientIdentifier?: 'issuer-and-serial' | 'subject-key-identifier';
  /** CMS EncryptedContentInfo cipher. Defaults to AES-128-CBC. */
  contentEncryption?: PdfPubSecContentEncryption;
  /** RSA KeyTransRecipientInfo parameters. Valid only for an RSA certificate. */
  keyTransport?: PdfRsaKeyTransportOptions;
}
```

### PdfPubSecEncryptionOptions

```text
interface PdfPubSecEncryptionOptions {
  recipients: PdfPubSecRecipient[];
  method?: 'rc4' | 'aes-128' | 'aes-256';
  /** RC4 crypt-filter key length, from 40 through 128 bits in 8-bit steps. */
  rc4KeyBits?: number;
  encryptMetadata?: boolean;
}
```

### PdfPubSecKeyAgreementOptions

```text
interface PdfPubSecKeyAgreementOptions {
  /** X9.63 KDF digest. Defaults to the RFC 5753 mandatory SHA-256 scheme. */
  kdf?: PdfEcdhKdf;
  /** RFC 3394 key-wrap algorithm. Defaults to the RFC 5753 mandatory AES-128 wrap. */
  keyWrap?: PdfAesKeyWrap;
  /** CMS user keying material. Defaults to 16 fresh random bytes; false omits it. */
  userKeyingMaterial?: Uint8Array | false;
}
```

### PdfEcdhKdf

```text
type PdfEcdhKdf = 'sha-1' | 'sha-224' | 'sha-256' | 'sha-384' | 'sha-512';
```

### PdfAesKeyWrap

```text
type PdfAesKeyWrap = 'aes-128' | 'aes-192' | 'aes-256';
```

### PdfPubSecContentEncryption

```text
type PdfPubSecContentEncryption = '3des' | 'aes-128' | 'aes-192' | 'aes-256';
```

### PdfRsaKeyTransportOptions

```text
interface PdfRsaKeyTransportOptions {
  /** Defaults to RSAES-PKCS1-v1_5 for compatibility. */
  algorithm?: 'pkcs1-v1_5' | 'oaep';
  /** RSAES-OAEP hash. Defaults to SHA-256 when OAEP is selected. */
  digest?: PdfRsaOaepDigest;
  /** RSAES-OAEP MGF1 hash. Defaults to `digest`. */
  mgfDigest?: PdfRsaOaepDigest;
  /** RSAES-OAEP label. Defaults to the empty string. */
  label?: Uint8Array;
}
```

### PdfRsaOaepDigest

```text
type PdfRsaOaepDigest = 'sha-1' | 'sha-224' | 'sha-256' | 'sha-384' | 'sha-512' | 'sha3-256' | 'sha3-384' | 'sha3-512';
```

### PdfEncryptionOptions

```text
interface PdfEncryptionOptions {
  /** User password (empty string = viewable without a password) */
  userPassword?: string;
  /** Owner password (empty string = same as user password) */
  ownerPassword?: string;
  /** Permission flags */
  permissions?: PdfPermissions;
  /** Encryption method (default: 'rc4-128') */
  method?: 'rc4-40' | 'rc4-128' | 'aes-128' | 'aes-256-r5' | 'aes-256';
  /** RC4 key length in bits for method 'rc4-128' (V=2, R=3): 40-128 in multiples of 8. Default 128. Ignored by 'rc4-40' (fixed V=1/R=2/40-bit) and AES. */
  rc4KeyBits?: number;
  encryptMetadata?: boolean;
}
```

### PdfPermissions

```text
interface PdfPermissions {
  /** Allow printing (default: true) */
  print?: boolean;
  /** Allow high-quality printing (default: true) */
  printHighQuality?: boolean;
  /** Allow copying content (default: true) */
  copy?: boolean;
  /** Allow adding/modifying annotations and form fields (default: true) */
  annotate?: boolean;
  /** Allow modifying the document (default: true) */
  modify?: boolean;
  /** Allow filling in form fields (default: true) */
  fillForms?: boolean;
  /** Allow text extraction for accessibility (default: true) */
  extractForAccessibility?: boolean;
  /** Allow document assembly (page insertion/rotation/deletion) (default: true) */
  assemble?: boolean;
}
```

## Referenced definitions (no direct import)

### EncryptionContext

```text
// Encryption context (used during PDF generation)
interface EncryptionContext {
  /** Contents of the /Encrypt dictionary */
  encryptDict: string[];
  /** Encrypt stream data */
  encryptStream(objNum: number, genNum: number, data: Uint8Array): Uint8Array;
  /** Encrypt a string */
  encryptString(objNum: number, genNum: number, str: string): Uint8Array;
  /** File identifier (hex) */
  fileId: string;
  /** PDF version ('1.7' or '2.0') */
  pdfVersion: string;
  /** Whether the document metadata stream is encrypted (/EncryptMetadata). */
  encryptMetadata: boolean;
}
```
