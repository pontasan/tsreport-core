---
type: reference
title: "Timestamps, certificates and validation evidence"
description: "RFC 3161 tokens, evidence stores, certificate chains and revocation data."
package_version: "1.1.0"
---

# Timestamps, certificates and validation evidence

Preserve the exact request and response bytes. Supply explicit trust anchors and validation time. Require a verification result for each expected field.

[`tsreport-core`](../lookup.md) · [Verify document protection, timestamps and signatures](../../advanced/signatures.md)

## Runtime exports

### buildRfc3161TimestampRequest

```text
// Builds a DER TimeStampReq for every PDF 2.0 MessageImprint digest.
function buildRfc3161TimestampRequest(messageImprint: Uint8Array, options?: Rfc3161RequestOptions): Uint8Array;
```

### parseRfc3161TimestampRequest

```text
// Parses and validates every TimeStampReq field used to correlate a TSA response.
function parseRfc3161TimestampRequest(request: Uint8Array): Rfc3161TimestampRequestInfo;
```

### parseRfc3161TimestampToken

```text
// Extracts and validates the complete TSTInfo from a TimeStampToken.
function parseRfc3161TimestampToken(token: Uint8Array): Rfc3161TimestampInfo;
```

### appendPdfLongTermValidation

```text
// Appends DSS/VRI validation data as an incremental update. Existing DSS data is merged by DER value so an LTV renewal never discards earlier evidence.
function appendPdfLongTermValidation(pdf: Uint8Array, input: PdfLongTermValidationInput): Uint8Array;
```

### readPdfDocumentSecurityStore

```text
// Reads and validates a PDF 2.0 Document Security Store and its VRI dictionaries.
function readPdfDocumentSecurityStore(pdf: Uint8Array): PdfDocumentSecurityStore | null;
```

### verifyPdfLongTermValidation

```text
// Verifies signature, time evidence, certificate path, and embedded revocation data for each VRI.
function verifyPdfLongTermValidation(pdf: Uint8Array, options: PdfLongTermValidationVerificationOptions): PdfLongTermValidationVerification[];
```

### pdfVriKey

```text
// Computes the VRI key from an exact lexical hexadecimal signature value.
function pdfVriKey(hexadecimalSignature: Uint8Array): string;
```

### verifyX509CertificateChain

```text
// Builds and cryptographically verifies an RFC 5280 certificate path and CRL status.
function verifyX509CertificateChain(options: X509CertificateChainOptions): X509CertificateChainValidation;
```

### parseAndVerifyX509Crl

```text
// Parses and verifies an RFC 5280 CertificateList against its issuer certificate.
function parseAndVerifyX509Crl(crl: Uint8Array, issuerCertificate: Uint8Array): ParsedX509Crl;
```

### parseAndVerifyOcspResponse

```text
// Parses and verifies an RFC 6960 OCSPResponse for one certificate.
function parseAndVerifyOcspResponse(response: Uint8Array, certificateDer: Uint8Array, issuerDer: Uint8Array, validationTime: Date): VerifiedOcspResponse;
```

## Type-only exports

### Rfc3161DigestAlgorithm

```text
type Rfc3161DigestAlgorithm = 'SHA-1' | 'SHA-256' | 'SHA-384' | 'SHA-512' | 'RIPEMD-160' | 'SHA3-256' | 'SHA3-384' | 'SHA3-512' | 'SHAKE256';
```

### Rfc3161Extension

```text
interface Rfc3161Extension {
  oid: string;
  critical: boolean;
  value: Uint8Array; // Contents of the Extension extnValue OCTET STRING.
}
```

### Rfc3161RequestOptions

```text
interface Rfc3161RequestOptions {
  digestAlgorithm?: Rfc3161DigestAlgorithm;
  policy?: string;
  nonce?: bigint;
  certReq?: boolean; // Defaults to true because a self-contained PDF timestamp needs the TSA certificate.
  extensions?: readonly Rfc3161Extension[];
}
```

### Rfc3161TimestampRequestInfo

```text
interface Rfc3161TimestampRequestInfo {
  digestAlgorithm: Rfc3161DigestAlgorithm;
  messageImprint: Uint8Array;
  policy: string | null;
  nonce: bigint | null;
  certReq: boolean;
  extensions: Rfc3161Extension[];
}
```

### Rfc3161Accuracy

```text
interface Rfc3161Accuracy {
  seconds: bigint;
  millis: number;
  micros: number;
}
```

### Rfc3161GeneralName

```text
interface Rfc3161GeneralName {
  tag: number; // ASN.1 GeneralName context-specific tag number.
  encoded: Uint8Array; // Complete DER encoding of the GeneralName choice.
}
```

### Rfc3161TimestampInfo

```text
interface Rfc3161TimestampInfo {
  digestAlgorithm: Rfc3161DigestAlgorithm;
  messageImprint: Uint8Array;
  policy: string;
  serialNumber: bigint;
  generationTime: Date;
  generationTimeText: string; // Exact DER GeneralizedTime text, preserving precision beyond milliseconds.
  generationTimeFraction: string | null; // Fractional-second digits, or null when genTime has second precision.
  accuracy: Rfc3161Accuracy | null;
  ordering: boolean;
  nonce: bigint | null;
  tsa: Rfc3161GeneralName | null;
  extensions: Rfc3161Extension[];
  certificatesIncluded: boolean;
  encodedTstInfo: Uint8Array;
}
```

### PdfVriClaimedTime

```text
type PdfVriClaimedTime = {
  kind: 'validation-time';
  value: Date;
} | {
  kind: 'timestamp-token';
  token: Uint8Array;
} | {
  kind: 'subsequent-document-timestamp';
};
```

### PdfVriInput

```text
interface PdfVriInput {
  fieldName: string; // Fully qualified signature field name reported by verifyPdfSignatures.
  certificates?: readonly Uint8Array[];
  ocspResponses?: readonly Uint8Array[];
  crls?: readonly Uint8Array[];
  claimedTime: PdfVriClaimedTime;
}
```

### PdfLongTermValidationInput

```text
interface PdfLongTermValidationInput {
  certificates?: readonly Uint8Array[];
  ocspResponses?: readonly Uint8Array[];
  crls?: readonly Uint8Array[];
  vri?: readonly PdfVriInput[];
}
```

### PdfValidationRelatedInformation

```text
interface PdfValidationRelatedInformation {
  vriKey: string;
  fieldName: string | null;
  certificates: Uint8Array[];
  ocspResponses: Uint8Array[];
  crls: Uint8Array[];
  claimedTime: PdfVriClaimedTime;
}
```

### PdfDocumentSecurityStore

```text
interface PdfDocumentSecurityStore {
  certificates: Uint8Array[];
  ocspResponses: Uint8Array[];
  crls: Uint8Array[];
  vri: PdfValidationRelatedInformation[];
}
```

### PdfLongTermValidationVerification

```text
interface PdfLongTermValidationVerification {
  fieldName: string;
  vriKey: string;
  signatureValid: boolean;
  claimedTimeValid: boolean;
  claimedTime: Date | null;
  certificateChain: X509CertificateChainValidation;
  valid: boolean;
}
```

### PdfLongTermValidationVerificationOptions

```text
interface PdfLongTermValidationVerificationOptions {
  trustAnchors: readonly Uint8Array[];
  validationTime?: Date;
}
```

### X509CertificateChainValidation

```text
interface X509CertificateChainValidation {
  valid: boolean;
  chain: Uint8Array[];
  validationTime: Date;
  revocation: Array<'good' | 'revoked' | 'unknown'>;
}
```

### X509CertificateChainOptions

```text
interface X509CertificateChainOptions {
  certificate: Uint8Array;
  intermediates?: readonly Uint8Array[];
  trustAnchors: readonly Uint8Array[];
  validationTime: Date;
  crls?: readonly Uint8Array[];
  ocspResponses?: readonly Uint8Array[];
}
```

### ParsedX509Crl

```text
interface ParsedX509Crl {
  issuer: Uint8Array;
  thisUpdate: Date;
  nextUpdate: Date | null;
  revokedSerialNumbers: Uint8Array[];
  encoded: Uint8Array;
}
```

### VerifiedOcspResponse

```text
interface VerifiedOcspResponse {
  status: 'good' | 'revoked' | 'unknown';
  producedAt: Date;
  thisUpdate: Date;
  nextUpdate: Date | null;
  responderCertificate: Uint8Array;
  encoded: Uint8Array;
}
```
