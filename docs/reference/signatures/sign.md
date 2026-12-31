---
type: reference
title: "PDF signatures and policy"
description: "signPdf, verifyPdfSignatures and preparePdfDocumentTimestamp."
package_version: "1.4.0"
---

# PDF signatures and policy

Sign complete PDF bytes with matching key and certificate material. Inspect each expected field and revision. Check digest, signature and policy flags independently.

[`tsreport-core`](../lookup.md) · [Verify document protection, timestamps and signatures](../../advanced/signatures.md)

Use unencrypted, non-linearized input for `signPdf`, `preparePdfDocumentTimestamp` and `appendPdfLongTermValidation`. Finish all full-file rewrites first. Set a unique `fieldName` for each new signature. The default for `signPdf` is `Signature1`.

## Runtime exports

### verifyPdfSignatures

```text
function verifyPdfSignatures(bytes: Uint8Array): PdfSignatureVerification[];
```

### signPdf

```text
function signPdf(input: PdfSignOptions): Uint8Array;
```

### preparePdfDocumentTimestamp

```text
function preparePdfDocumentTimestamp(pdf: Uint8Array, options?: PdfDocumentTimestampOptions): PdfDocumentTimestampPreparation;
```

### signRsaPkcs1Sha256

```text
// RSASSA-PKCS1-v1_5 sign (RFC 8017 8.2.1): DigestInfo(SHA-256, digest) padded as 0x00 0x01 0xFF..0xFF 0x00 T, then RSA private-key exponentiation.
function signRsaPkcs1Sha256(key: RsaPrivateKey, digest: Uint8Array): Uint8Array;
```

### buildCmsSignedData

```text
function buildCmsSignedData(key: RsaPrivateKey, certDer: Uint8Array, issuerDer: Uint8Array, serial: bigint, contentDigest: Uint8Array, signingTime: Date, cades?: boolean): Uint8Array;
```

### parseRsaPrivateKey

```text
// Parses a PKCS#8 (PrivateKeyInfo) or PKCS#1 (RSAPrivateKey) DER private key and returns the RSA modulus and private exponent.
function parseRsaPrivateKey(der: Uint8Array): RsaPrivateKey;
```

## Type-only exports

### PdfSignatureVerification

```text
interface PdfSignatureVerification {
  fieldName: string | null; // Fully qualified signature field name, or null for a document-level dict
  subFilter: string;
  byteRange: number[]; // /ByteRange pairs as stored (offset, length, ...)
  signedRevisionLength: number; // End offset of the PDF revision protected by this signature.
  vriKey: string; // Uppercase SHA-1 key used by the document security store /VRI dictionary.
  coversWholeDocument: boolean; // Checks coverage against the current file length. Appending another revision makes this false for earlier signatures.
  digestAlgorithm: string; // Digest algorithm used over the byte ranges (e.g. "SHA-256")
  signatureAlgorithm: 'RSA-PKCS1-v1_5' | 'RSA-PSS' | 'DSA' | 'ECDSA' | 'EdDSA'; // Cryptographic signature primitive declared by CMS.
  signerIdentifier: 'issuer-and-serial' | 'subject-key-identifier'; // CMS SignerIdentifier representation.
  /** Effective RSASSA-PSS parameters, including RFC 4055 defaults. */
  rsaPssParameters: {
    hashAlgorithm: string;
    mgfDigestAlgorithm: string;
    saltLength: number;
  } | null;
  digestValid: boolean; // True when the byte-range digest matches the signed message digest
  signatureValid: boolean; // True when the CMS/RSA signature verifies against the signer certificate
  signerCommonName: string | null; // Subject common name of the signer certificate
  signerCertificate: Uint8Array; // DER signer certificate selected by the CMS SignerIdentifier.
  signingTime: Date | null; // Signing time from the signed attributes, or the /M dictionary entry
  docMdpPermission: number | null;
  /** FieldMDP transform (ISO 32000-1 12.8.2.4), when present */
  fieldMdp: {
    action: 'All' | 'Include' | 'Exclude';
    fields: string[];
  } | null;
  fieldLock: PdfSignatureFieldLock | null; // Signature field lock policy imported from the indirect /Lock dictionary.
  seedValue: PdfSignatureSeedValue | null; // Signature field seed constraints imported from the indirect /SV dictionary.
  seedConstraintsValid: boolean | null; // Whether the actual signature satisfies every required seed constraint.
  usageRights: PdfUsageRights | null; // Usage-rights transform parameters when this signature carries a UR transform.
  permissionsValid: boolean; // Whether DocMDP/UR transforms are bound to this dictionary through catalog /Perms.
  modifiedAfterSigning: boolean; // True when bytes follow the signed revision — an incremental update was appended after signing (its own legitimacy is governed by DocMDP).
}
```

### PdfSignatureFieldSelection

```text
type PdfSignatureFieldSelection = {
  action: 'All';
} | {
  action: 'Include' | 'Exclude';
  fields: string[];
};
```

### PdfSignatureFieldLock

```text
type PdfSignatureFieldLock = PdfSignatureFieldSelection & {
  permission?: 1 | 2 | 3; // Lock dictionary permission introduced by PDF 2.0.
};
```

### PdfSignatureSeedConstraint

```text
type PdfSignatureSeedConstraint = 'Filter' | 'SubFilter' | 'V' | 'Reasons' | 'LegalAttestation' | 'AddRevInfo' | 'DigestMethod';
```

### PdfCertificateSeedConstraint

```text
type PdfCertificateSeedConstraint = 'Subject' | 'Issuer' | 'OID' | 'SubjectDN' | 'KeyUsage' | 'URL';
```

### PdfCertificateSeedValue

```text
interface PdfCertificateSeedValue {
  required?: PdfCertificateSeedConstraint[];
  subjectCertificates?: Uint8Array[];
  subjectDN?: Array<Record<string, string>>;
  keyUsage?: string[];
  issuerCertificates?: Uint8Array[];
  policyOids?: string[];
  url?: string;
  urlType?: string;
  signaturePolicyCommitmentTypes?: string[]; // PDF 2.0 signature-policy commitment type identifiers.
}
```

### PdfSignatureSeedValue

```text
interface PdfSignatureSeedValue {
  required?: PdfSignatureSeedConstraint[];
  filter?: string;
  subFilters?: string[];
  digestMethods?: Array<'SHA1' | 'SHA256' | 'SHA384' | 'SHA512' | 'RIPEMD160' | 'SHA3-256' | 'SHA3-384' | 'SHA3-512' | 'SHAKE256'>;
  version?: 1 | 2 | 3; // 1/2 are defined by PDF 1.5/1.7; 3 denotes PDF 2.0 capability.
  certificate?: PdfCertificateSeedValue;
  reasons?: string[];
  mdpPermission?: 0 | 1 | 2 | 3;
  timestamp?: {
    url: string;
    required?: boolean;
  };
  legalAttestations?: string[];
  addRevInfo?: boolean;
}
```

### PdfUsageRights

```text
interface PdfUsageRights {
  document?: Array<'FullSave'>;
  message?: string;
  annotations?: Array<'Create' | 'Delete' | 'Modify' | 'Copy' | 'Import' | 'Export' | 'Online' | 'SummaryView'>;
  form?: Array<'FillIn' | 'Import' | 'Export' | 'SubmitStandalone' | 'SpawnTemplate' | 'BarcodePlaintext' | 'Online'>;
  formEx?: Array<'BarcodePlaintext'>;
  signature?: Array<'Modify'>;
  embeddedFiles?: Array<'Create' | 'Delete' | 'Modify' | 'Import'>;
  restrictOtherHandlers?: boolean;
}
```

### RsaPrivateKey

```text
// RSA private key material (from a PKCS#1 or PKCS#8 parse).
interface RsaPrivateKey {
  modulus: bigint;
  privateExponent: bigint;
}
```

### PdfSignOptions

```text
interface PdfSignOptions {
  pdf: Uint8Array;
  privateKeyDer: Uint8Array;
  privateKeyPassword?: string | Uint8Array; // Password for an RFC 8018 PBES2-encrypted PKCS#8 private key.
  certDer: Uint8Array;
  signingTime: Date;
  reason?: string;
  contactInfo?: string;
  name?: string;
  fieldName?: string;
  subFilter?: PdfLocalSignatureSubFilter; // Signature profile. CAdES adds the ESS signing-certificate-v2 attribute.
  digestAlgorithm?: PdfSignatureDigestAlgorithm; // CMS digest algorithm. Defaults to SHA-256.
  signatureAlgorithm?: PdfSignatureAlgorithm; // Signature primitive. Defaults to the certificate key type.
  signerIdentifier?: 'issuer-and-serial' | 'subject-key-identifier'; // CMS SignerIdentifier form. Defaults to issuerAndSerialNumber.
  rsaPss?: PdfRsaPssOptions; // RSASSA-PSS parameters when signatureAlgorithm is rsa-pss.
  fieldLock?: PdfSignatureFieldLock;
  seedValue?: PdfSignatureSeedValue;
  docMdpPermission?: 1 | 2 | 3;
  fieldMdp?: PdfSignatureFieldSelection;
  usageRights?: PdfUsageRights;
  legalAttestation?: string; // Selection made from /SV /LegalAttestation when that constraint is required.
  credentialSourceUrl?: string; // Credential source used to satisfy a non-Browser certificate seed /URL constraint.
}
```

### PdfSignatureDigestAlgorithm

```text
type PdfSignatureDigestAlgorithm = 'SHA-1' | 'SHA-256' | 'SHA-384' | 'SHA-512' | 'RIPEMD-160' | 'SHA3-256' | 'SHA3-384' | 'SHA3-512' | 'SHAKE256';
```

### PdfSignatureAlgorithm

```text
type PdfSignatureAlgorithm = 'rsa-pkcs1-v1_5' | 'rsa-pss' | 'dsa' | 'ecdsa' | 'eddsa';
```

### PdfLocalSignatureSubFilter

```text
type PdfLocalSignatureSubFilter = 'adbe.x509.rsa_sha1' | 'adbe.pkcs7.sha1' | 'adbe.pkcs7.detached' | 'ETSI.CAdES.detached';
```

### PdfRsaPssOptions

```text
interface PdfRsaPssOptions {
  mgfDigestAlgorithm?: PdfSignatureDigestAlgorithm; // MGF1 digest. Defaults to the message digest algorithm.
  saltLength?: number; // Salt length in bytes. Defaults to the message digest length.
  salt?: Uint8Array; // Exact salt for deterministic external-vector generation.
}
```

### PdfDocumentTimestampPreparation

```text
interface PdfDocumentTimestampPreparation {
  request: Uint8Array; // DER TimeStampReq to send to an RFC 3161 timestamp authority.
  requestInfo: Rfc3161TimestampRequestInfo; // Parsed request fields used to correlate the returned token.
  messageImprint: Uint8Array; // Digest placed in the request MessageImprint.
  finish(timestampToken: Uint8Array): Uint8Array; // Embeds and validates the returned TimeStampToken.
}
```

### PdfDocumentTimestampOptions

```text
interface PdfDocumentTimestampOptions extends Rfc3161RequestOptions {
  fieldName?: string; // Signature field name. Use a distinct name for each timestamp renewal.
}
```

## Referenced definitions (no direct import)

### CmsDetachedSignatureVerification (local to OpenTypeSignatureVerification)

```text
interface CmsDetachedSignatureVerification {
  readonly digestAlgorithm: string;
  readonly signatureAlgorithm: 'RSA-PKCS1-v1_5' | 'RSA-PSS' | 'DSA' | 'ECDSA' | 'EdDSA';
  readonly signerIdentifier: 'issuer-and-serial' | 'subject-key-identifier';
  readonly rsaPssParameters: {
    hashAlgorithm: string;
    mgfDigestAlgorithm: string;
    saltLength: number;
  } | null;
  readonly digestValid: boolean;
  readonly signatureValid: boolean;
  readonly signerCommonName: string | null;
  readonly signerCertificate: Uint8Array;
  readonly signingTime: Date | null;
}
```

## Referenced contracts

* [Rfc3161RequestOptions, Rfc3161TimestampRequestInfo](time.md)
