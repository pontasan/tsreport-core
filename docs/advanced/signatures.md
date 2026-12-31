---
type: recipe
title: "Verify document protection, timestamps and signatures"
description: "Choose the credential path and inspect each revision and its validation material."
package_version: "1.4.0"
---

# Verify document protection, timestamps and signatures

* Choose one [encryption model](../reference/signatures/encryption.md). Use `encryption` for passwords or `publicKeyEncryption` for certificate recipients. Test opening with the corresponding password or `recipient` using `PdfImporter.open`. Keep keys and credentials out of the template.
* Use unencrypted, non-linearized PDFs for signing, timestamps and long-term validation updates. Choose a distinct `fieldName` per signature. An incremental update changes `coversWholeDocument` for previous signatures. Check their validity separately.
* Finish page edits and file rewrites before [signing](../reference/signatures/sign.md). Pass the original PDF, matching DER certificate and private key, signing time and intended field name to `signPdf`. Use `privateKeyPassword` for supported encrypted key material. Keep the returned bytes. A signature field alone contains no proof.
* Call `verifyPdfSignatures(signedBytes)`. Require a result for every expected field before checking its flags. Match the expected field and revision. Check `digestValid`, `signatureValid`, `permissionsValid`, `seedConstraintsValid` when applicable and `modifiedAfterSigning`. Compare `signedRevisionLength` to the current file length. A later revision requires separate review.
* For a [document timestamp](../reference/signatures/sign.md), `preparePdfDocumentTimestamp(pdf, options)` provides DER `request`, `requestInfo`, `messageImprint` and `finish`. Obtain a matching token via the application's timestamp service. Supply the token to that same preparation's `finish`. Keep the new PDF bytes.
* For [long-term evidence](../reference/signatures/time.md) inspect `readPdfDocumentSecurityStore(pdf)`, which can return `null`. Supply certificates, OCSP responses, CRLs and field-specific validation material to `appendPdfLongTermValidation`. Check `verifyPdfLongTermValidation(pdf, { trustAnchors, validationTime })` against the expected fields and application trust anchors. An empty array proves no field was verified. Evaluate certificate chains separately from [primitive signature checks](../reference/signatures/primitives.md).
