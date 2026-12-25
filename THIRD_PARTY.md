# Third-party content

Interop Viewer (Apache License 2.0) contains definitions derived from the sources below, and the
open-source packages listed with their licences in the "Software" section.

## HL7 v2 definitions

The HL7 v2 definitions (segments, fields, datatypes, message structures, trigger events and tables
for HL7 v2.1 to v2.9) are derived from the HL7 Version 2 standard, © Health Level Seven
International (https://www.hl7.org). They were generated from hl7v2-dictionary 2.3.6 by Panates
(https://github.com/panates/node-hl7v2), BSD 3-Clause License:

```
BSD 3-Clause License

Copyright (c) 2017, Panates

Redistribution and use in source and binary forms, with or without
modification, are permitted provided that the following conditions are met:

1. Redistributions of source code must retain the above copyright notice, this
   list of conditions and the following disclaimer.

2. Redistributions in binary form must reproduce the above copyright notice,
   this list of conditions and the following disclaimer in the documentation
   and/or other materials provided with the distribution.

3. Neither the name of the copyright holder nor the names of its
   contributors may be used to endorse or promote products derived from
   this software without specific prior written permission.

THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS "AS IS"
AND ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE
IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE ARE
DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT HOLDER OR CONTRIBUTORS BE LIABLE
FOR ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY, OR CONSEQUENTIAL
DAMAGES (INCLUDING, BUT NOT LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR
SERVICES; LOSS OF USE, DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER
CAUSED AND ON ANY THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY,
OR TORT (INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE
OF THIS SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.
```

## Dutch profile

The Dutch profile (BSN, AGB, UZI and UZOVI identifiers, Dutch name order, Dutch table values and the
Z-segments ZCO, ZDB, ZDH, ZOP, ZPI, ZPV and the financial Z-segments) is based on the HL7 v2
implementation guides of Stichting HL7 Nederland (https://www.hl7.nl), versions 2.2, 2.3 and 2.4,
and on "Het Burgerservicenummer in HL7 v2.4-berichten" (HL7 Nederland). The UZOVI notation follows
the ZorgDomein interface specifications. Only structural data (codes, field names, datatypes) is
included, no text of the guides.

The ZBE segment (IHE PAM) follows the IHE IT Infrastructure Technical Framework, Volume 2,
transaction ITI-31 (https://www.ihe.net).

## Dutch EDIFACT care messages

The EDIFACT message definitions (segment layouts, element numbers, formats, status and usage, code
values) are adapted from these specifications of Nictiz (https://www.nictiz.nl), licensed under
Creative Commons Attribution 4.0 International (CC BY 4.0,
https://creativecommons.org/licenses/by/4.0/):

- Specificatie berichten 3i-project, versie 3.BSN (2014): MEDLAB, MEDRAD, MEDMUT, MEDREC, MEDSPE,
  MEDOVZ, MEDVRI, MEDEHB, MEDSER;
- Specialistenbrief-bericht 3.1 BSN (2010);
- Huisartsenbrief en specialistenbrief bericht 3.3 BSN (2008);
- Patiëntmutatie-bericht 3.1 BSN (2008);
- Implementatiehandleiding Medisch Recept Afleverbericht 3.2H BSN (2013).

Changes: only the elements the messages use are included, code meanings and notes are short
summaries, and a few evident misprints are corrected. The service segments (UNB, UNH, UNT, UNZ, UNG,
UNE) follow ISO 9735.

## FHIR R4

`packages/fhir/data` is derived from the definitions of HL7 FHIR R4 (4.0.1, https://hl7.org/fhir/R4/),
published by Health Level Seven International under Creative Commons "No Rights Reserved" (CC0):
resources, datatypes, short descriptions, cardinalities and the code lists with a required binding.

## Dutch FHIR profiles

`packages/fhir/data/nl-core.json` is derived from the packages `nictiz.fhir.nl.r4.nl-core` and
`nictiz.fhir.nl.r4.zib2020` (0.12.1-beta.1, https://simplifier.net/packages/nictiz.fhir.nl.r4.nl-core)
of Nictiz, published under Creative Commons CC0 1.0, and the standard extensions of FHIR R4 they use.
Only cardinalities, datatypes, fixed values and slices that differ from FHIR R4 are included; no value
sets. Single LOINC and SNOMED CT codes that a profile fixes are included as identifiers, without
descriptions. LOINC® is a registered trademark of Regenstrief Institute, Inc.; SNOMED CT® of SNOMED
International.

## DICOM

`packages/dicom/data` holds the tags, value representations, multiplicities and names, and the names
of unique identifiers, from the data dictionary of the DICOM Standard, part PS3.6 (© National
Electrical Manufacturers Association, https://www.dicomstandard.org).

## Trademarks

HL7® and FHIR® are registered trademarks of Health Level Seven International. DICOM® is the registered
trademark of the National Electrical Manufacturers Association. Interop Viewer is not
affiliated with or endorsed by these organisations.
