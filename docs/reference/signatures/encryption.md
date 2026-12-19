---
type: reference
title: "Password and recipient encryption"
description: "PdfEncryptionOptions, PdfPubSecEncryptionOptions and PubSecCredential."
package_version: "1.0.4"
---

# Password and recipient encryption

Choose encryption for passwords or publicKeyEncryption for recipients. Supply matching credentials at open. Keep credentials outside templates and diagnostics.

[`tsreport-core`](../lookup.md) · [Verify document protection, timestamps and signatures](../../advanced/signatures.md)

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
  certificate: Uint8Array; // Recipient X.509 certificate, DER-encoded
  privateKey: Uint8Array; // Recipient private key, DER-encoded as PKCS#8, PKCS#1, or SEC1 ECPrivateKey.
  privateKeyPassword?: string | Uint8Array; // Password for an RFC 8018 PBES2-encrypted PKCS#8 private key.
}
```

### PdfPubSecRecipient

```text
interface PdfPubSecRecipient {
  certificate: Uint8Array; // X.509 recipient certificate, DER encoded. RSA and named-curve EC keys are supported.
  permissions?: PdfPermissions; // Permissions carried in this recipient's CMS envelope.
  keyAgreement?: PdfPubSecKeyAgreementOptions; // ECDH envelope parameters. Valid only for an EC recipient certificate.
  recipientIdentifier?: 'issuer-and-serial' | 'subject-key-identifier'; // CMS recipient identifier form. Defaults to issuerAndSerialNumber.
  contentEncryption?: PdfPubSecContentEncryption; // CMS EncryptedContentInfo cipher. Defaults to AES-128-CBC.
  keyTransport?: PdfRsaKeyTransportOptions; // RSA KeyTransRecipientInfo parameters. Valid only for an RSA certificate.
}
```

### PdfPubSecEncryptionOptions

```text
interface PdfPubSecEncryptionOptions {
  recipients: PdfPubSecRecipient[];
  method?: 'rc4' | 'aes-128' | 'aes-256';
  rc4KeyBits?: number; // RC4 crypt-filter key length, from 40 through 128 bits in 8-bit steps.
  encryptMetadata?: boolean;
}
```

### PdfPubSecKeyAgreementOptions

```text
interface PdfPubSecKeyAgreementOptions {
  kdf?: PdfEcdhKdf; // X9.63 KDF digest. Defaults to the RFC 5753 mandatory SHA-256 scheme.
  keyWrap?: PdfAesKeyWrap; // RFC 3394 key-wrap algorithm. Defaults to the RFC 5753 mandatory AES-128 wrap.
  userKeyingMaterial?: Uint8Array | false; // CMS user keying material. Defaults to 16 fresh random bytes; false omits it.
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
  algorithm?: 'pkcs1-v1_5' | 'oaep'; // Defaults to RSAES-PKCS1-v1_5 for compatibility.
  digest?: PdfRsaOaepDigest; // RSAES-OAEP hash. Defaults to SHA-256 when OAEP is selected.
  mgfDigest?: PdfRsaOaepDigest; // RSAES-OAEP MGF1 hash. Defaults to `digest`.
  label?: Uint8Array; // RSAES-OAEP label. Defaults to the empty string.
}
```

### PdfRsaOaepDigest

```text
type PdfRsaOaepDigest = 'sha-1' | 'sha-224' | 'sha-256' | 'sha-384' | 'sha-512' | 'sha3-256' | 'sha3-384' | 'sha3-512';
```

### PdfEncryptionOptions

```text
interface PdfEncryptionOptions {
  userPassword?: string; // User password (empty string = viewable without a password)
  ownerPassword?: string; // Owner password (empty string = same as user password)
  permissions?: PdfPermissions; // Permission flags
  method?: 'rc4-40' | 'rc4-128' | 'aes-128' | 'aes-256-r5' | 'aes-256'; // Encryption method (default: 'rc4-128')
  rc4KeyBits?: number; // RC4 key length in bits for method 'rc4-128' (V=2, R=3): 40-128 in multiples of 8. Default 128. Ignored by 'rc4-40' (fixed V=1/R=2/40-bit) and AES.
  encryptMetadata?: boolean;
}
```

### PdfPermissions

```text
interface PdfPermissions {
  print?: boolean; // Allow printing (default: true)
  printHighQuality?: boolean; // Allow high-quality printing (default: true)
  copy?: boolean; // Allow copying content (default: true)
  annotate?: boolean; // Allow adding/modifying annotations and form fields (default: true)
  modify?: boolean; // Allow modifying the document (default: true)
  fillForms?: boolean; // Allow filling in form fields (default: true)
  extractForAccessibility?: boolean; // Allow text extraction for accessibility (default: true)
  assemble?: boolean; // Allow document assembly (page insertion/rotation/deletion) (default: true)
}
```

## Referenced definitions (no direct import)

### EncryptionContext (local to createPubSecEncryptionContext)

```text
// Encryption context (used during PDF generation)
interface EncryptionContext {
  encryptDict: string[]; // Contents of the /Encrypt dictionary
  encryptStream(objNum: number, genNum: number, data: Uint8Array): Uint8Array; // Encrypt stream data
  encryptString(objNum: number, genNum: number, str: string): Uint8Array; // Encrypt a string
  fileId: string; // File identifier (hex)
  pdfVersion: string; // PDF version ('1.7' or '2.0')
  encryptMetadata: boolean; // Whether the document metadata stream is encrypted (/EncryptMetadata).
}
```
