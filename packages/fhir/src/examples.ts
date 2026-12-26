/** Example resources for tests and the examples menu. All data is fictitious (test BSN). */
const PATIENT = {
  resourceType: 'Patient',
  id: 'patient-1',
  meta: { profile: ['http://nictiz.nl/fhir/StructureDefinition/nl-core-Patient'] },
  identifier: [
    { system: 'http://fhir.nl/fhir/NamingSystem/bsn', value: '999999990' },
    { system: 'https://voorbeeldziekenhuis.example/patientnummer', value: '0123456' },
  ],
  name: [
    {
      use: 'official',
      text: 'Jan de Vries',
      family: 'de Vries',
      _family: {
        extension: [
          {
            url: 'http://hl7.org/fhir/StructureDefinition/humanname-own-prefix',
            valueString: 'de',
          },
          {
            url: 'http://hl7.org/fhir/StructureDefinition/humanname-own-name',
            valueString: 'Vries',
          },
        ],
      },
      given: ['Jan'],
      // Required by nl-core: is this a given name, an initial or the name used daily.
      _given: [
        {
          extension: [
            {
              url: 'http://hl7.org/fhir/StructureDefinition/iso21090-EN-qualifier',
              valueCode: 'BR',
            },
          ],
        },
      ],
    },
  ],
  telecom: [{ system: 'phone', value: '+31201234567', use: 'home' }],
  gender: 'male',
  birthDate: '1980-01-01',
  address: [
    {
      use: 'home',
      line: ['Dorpsstraat 12'],
      city: 'Ergens',
      postalCode: '1234AB',
      country: 'NL',
    },
  ],
};

const observation = (
  id: string,
  code: [code: string, display: string],
  value: number,
  unit: string,
  [low, high]: [number, number],
  flag?: [code: string, display: string],
) => ({
  fullUrl: `https://fhir.example.org/Observation/${id}`,
  resource: {
    resourceType: 'Observation',
    id,
    status: 'final',
    category: [
      {
        coding: [
          {
            system: 'http://terminology.hl7.org/CodeSystem/observation-category',
            code: 'laboratory',
          },
        ],
      },
    ],
    code: { coding: [{ system: 'http://loinc.org', code: code[0], display: code[1] }] },
    subject: { reference: 'Patient/patient-1', display: 'Jan de Vries' },
    effectiveDateTime: '2026-12-09T08:15:00+01:00',
    valueQuantity: { value, unit, system: 'http://unitsofmeasure.org', code: unit },
    ...(flag
      ? {
          interpretation: [
            {
              coding: [
                {
                  system: 'http://terminology.hl7.org/CodeSystem/v3-ObservationInterpretation',
                  code: flag[0],
                  display: flag[1],
                },
              ],
            },
          ],
        }
      : {}),
    referenceRange: [{ low: { value: low, unit }, high: { value: high, unit } }],
  },
});

const BUNDLE = {
  resourceType: 'Bundle',
  type: 'collection',
  timestamp: '2026-12-09T14:32:00+01:00',
  entry: [
    { fullUrl: 'https://fhir.example.org/Patient/patient-1', resource: PATIENT },
    {
      fullUrl: 'https://fhir.example.org/DiagnosticReport/uitslag-1',
      resource: {
        resourceType: 'DiagnosticReport',
        id: 'uitslag-1',
        text: {
          status: 'generated',
          div: '<div xmlns="http://www.w3.org/1999/xhtml"><p><b>Labuitslag</b></p><table><tr><th>Bepaling</th><th>Waarde</th></tr><tr><td>Hemoglobine</td><td>8,1 mmol/L</td></tr><tr><td>Kalium</td><td>5,4 mmol/L (hoog)</td></tr></table></div>',
        },
        status: 'final',
        code: {
          coding: [{ system: 'http://loinc.org', code: '11502-2', display: 'Laboratory report' }],
        },
        subject: { reference: 'Patient/patient-1', display: 'Jan de Vries' },
        issued: '2026-12-09T14:32:00+01:00',
        result: [{ reference: 'Observation/hb' }, { reference: 'Observation/kalium' }],
      },
    },
    observation('hb', ['59260-0', 'Hemoglobin [Moles/volume] in Blood'], 8.1, 'mmol/L', [8.5, 11]),
    observation(
      'kalium',
      ['2823-3', 'Potassium [Moles/volume] in Serum or Plasma'],
      5.4,
      'mmol/L',
      [3.5, 5],
      ['H', 'High'],
    ),
  ],
};

export const EXAMPLE_FHIR_PATIENT = JSON.stringify(PATIENT, null, 2);
export const EXAMPLE_FHIR_BUNDLE = JSON.stringify(BUNDLE, null, 2);

export const EXAMPLE_FHIR_XML = `<?xml version="1.0" encoding="UTF-8"?>
<Appointment xmlns="http://hl7.org/fhir">
  <id value="afspraak-1"/>
  <contained>
    <Patient>
      <id value="pat"/>
      <identifier>
        <system value="http://fhir.nl/fhir/NamingSystem/bsn"/>
        <value value="999910024"/>
      </identifier>
      <name>
        <family value="Smit"/>
        <given value="Lotte"/>
      </name>
      <gender value="female"/>
      <birthDate value="1990-07-07"/>
    </Patient>
  </contained>
  <status value="booked"/>
  <description value="Controle afspraak"/>
  <start value="2026-12-15T09:30:00+01:00"/>
  <end value="2026-12-15T09:50:00+01:00"/>
  <participant>
    <actor>
      <reference value="#pat"/>
      <display value="Lotte Smit"/>
    </actor>
    <status value="accepted"/>
  </participant>
</Appointment>
`;

const PATIENT_REF = { reference: 'Patient/patient-1', display: 'Jan de Vries' };
const REQUESTER = { display: 'A. Longarts' };
const DCM = 'http://dicom.nema.org/resources/ontology/DCM';
const CT_CHEST = {
  coding: [{ system: 'http://loinc.org', code: '24627-2', display: 'CT Chest' }],
  text: 'CT thorax',
};

/** One CT image, as listed in a series. */
const ctImage = (series: number, n: number) => ({
  uid: `2.25.20261210.${series}.${n}`,
  sopClass: { system: 'urn:ietf:rfc:3986', code: 'urn:oid:1.2.840.10008.5.1.4.1.1.2' },
  number: n,
});

const ctSeries = (n: number, started: string, description: string, instances: number) => ({
  uid: `2.25.20261210.${n}`,
  number: n,
  modality: { system: DCM, code: 'CT', display: 'Computed Tomography' },
  description,
  numberOfInstances: instances,
  bodySite: { system: 'http://snomed.info/sct', code: '51185008', display: 'Thoracic structure' },
  started,
  instance: Array.from({ length: instances }, (_, i) => ctImage(n, i + 1)),
});

const IMAGING_STUDY = {
  resourceType: 'ImagingStudy',
  id: 'ct-thorax',
  identifier: [
    { use: 'official', system: 'urn:dicom:uid', value: 'urn:oid:2.25.20261210' },
    {
      type: {
        coding: [{ system: 'http://terminology.hl7.org/CodeSystem/v2-0203', code: 'ACSN' }],
        text: 'Accession number',
      },
      system: 'https://voorbeeldziekenhuis.example/accession',
      value: 'RAD20261210001',
    },
  ],
  status: 'available',
  modality: [{ system: DCM, code: 'CT', display: 'Computed Tomography' }],
  subject: PATIENT_REF,
  started: '2026-12-10T08:00:00+01:00',
  basedOn: [{ reference: 'ServiceRequest/aanvraag-1', display: 'Aanvraag CT thorax' }],
  referrer: REQUESTER,
  numberOfSeries: 2,
  numberOfInstances: 5,
  procedureCode: [CT_CHEST],
  reasonCode: [{ text: 'Hoesten sinds 3 weken' }],
  description: 'CT thorax met contrast',
  series: [
    ctSeries(1, '2026-12-10T08:02:00+01:00', 'Overzicht', 2),
    ctSeries(2, '2026-12-10T08:05:00+01:00', 'Thorax axiaal 1 mm', 3),
  ],
};

/** A radiology order from request to report. */
const IMAGING_BUNDLE = {
  resourceType: 'Bundle',
  type: 'collection',
  timestamp: '2026-12-10T11:20:00+01:00',
  entry: [
    PATIENT,
    {
      resourceType: 'ServiceRequest',
      id: 'aanvraag-1',
      identifier: [{ system: 'https://voorbeeldziekenhuis.example/ordernummer', value: 'PLC789' }],
      status: 'completed',
      intent: 'order',
      priority: 'routine',
      code: CT_CHEST,
      subject: PATIENT_REF,
      authoredOn: '2026-12-09T09:05:00+01:00',
      requester: REQUESTER,
      reasonCode: [{ text: 'Hoesten sinds 3 weken' }],
    },
    IMAGING_STUDY,
    {
      resourceType: 'DiagnosticReport',
      id: 'verslag-1',
      text: {
        status: 'generated',
        div: '<div xmlns="http://www.w3.org/1999/xhtml"><p><b>CT thorax</b></p><p>Normale hartgrootte. Geen consolidaties, geen pleuravocht.</p><p><b>Conclusie:</b> geen afwijkingen die de klachten verklaren.</p></div>',
      },
      basedOn: [{ reference: 'ServiceRequest/aanvraag-1' }],
      status: 'final',
      category: [
        {
          coding: [
            {
              system: 'http://terminology.hl7.org/CodeSystem/v2-0074',
              code: 'RAD',
              display: 'Radiology',
            },
          ],
        },
      ],
      code: {
        coding: [
          { system: 'http://loinc.org', code: '18748-4', display: 'Diagnostic imaging study' },
        ],
      },
      subject: PATIENT_REF,
      effectiveDateTime: '2026-12-10T08:00:00+01:00',
      issued: '2026-12-10T11:20:00+01:00',
      resultsInterpreter: [{ display: 'R. Radioloog' }],
      imagingStudy: [{ reference: 'ImagingStudy/ct-thorax' }],
      conclusion: 'Geen afwijkingen die de klachten verklaren.',
    },
  ].map((resource) => ({
    fullUrl: `https://fhir.example.org/${resource.resourceType}/${resource.id}`,
    resource,
  })),
};

const MEDICATION_REQUEST = {
  resourceType: 'MedicationRequest',
  id: 'recept-1',
  status: 'active',
  intent: 'order',
  medicationCodeableConcept: {
    coding: [{ system: 'http://www.whocc.no/atc', code: 'N02BE01', display: 'paracetamol' }],
    text: 'Paracetamol tablet 500 mg',
  },
  subject: PATIENT_REF,
  authoredOn: '2026-12-09T10:30:00+01:00',
  requester: REQUESTER,
  dosageInstruction: [
    {
      text: 'Zo nodig 1 tot 2 tabletten, maximaal 4 keer per dag',
      timing: { repeat: { frequencyMax: 4, frequency: 1, period: 1, periodUnit: 'd' } },
      asNeededBoolean: true,
      route: { text: 'oraal' },
      doseAndRate: [
        {
          doseRange: { low: { value: 1, unit: 'tablet' }, high: { value: 2, unit: 'tabletten' } },
        },
      ],
    },
  ],
  dispenseRequest: {
    validityPeriod: { start: '2026-12-09', end: '2026-12-23' },
    quantity: { value: 30, unit: 'tabletten' },
  },
};

const ALLERGY = {
  resourceType: 'AllergyIntolerance',
  id: 'allergie-1',
  clinicalStatus: {
    coding: [
      {
        system: 'http://terminology.hl7.org/CodeSystem/allergyintolerance-clinical',
        code: 'active',
      },
    ],
  },
  verificationStatus: {
    coding: [
      {
        system: 'http://terminology.hl7.org/CodeSystem/allergyintolerance-verification',
        code: 'confirmed',
      },
    ],
  },
  type: 'allergy',
  category: ['medication'],
  criticality: 'high',
  code: { text: 'Penicilline' },
  patient: PATIENT_REF,
  onsetDateTime: '2015',
  recordedDate: '2026-12-09',
  reaction: [{ manifestation: [{ text: 'Huiduitslag' }], severity: 'moderate' }],
};

/** What a FHIR server answers when it refuses a message. */
const OPERATION_OUTCOME = {
  resourceType: 'OperationOutcome',
  issue: [
    {
      severity: 'error',
      code: 'required',
      diagnostics: 'Verplicht element ontbreekt: ImagingStudy.subject',
      expression: ['ImagingStudy.subject'],
    },
    {
      severity: 'warning',
      code: 'code-invalid',
      diagnostics: 'Onbekende code voor ImagingStudy.modality',
      expression: ['ImagingStudy.modality[0]'],
    },
  ],
};

export const EXAMPLE_FHIR_IMAGING_STUDY = JSON.stringify(IMAGING_STUDY, null, 2);
export const EXAMPLE_FHIR_IMAGING_BUNDLE = JSON.stringify(IMAGING_BUNDLE, null, 2);
export const EXAMPLE_FHIR_MEDICATION = JSON.stringify(MEDICATION_REQUEST, null, 2);
export const EXAMPLE_FHIR_ALLERGY = JSON.stringify(ALLERGY, null, 2);
export const EXAMPLE_FHIR_OUTCOME = JSON.stringify(OPERATION_OUTCOME, null, 2);
