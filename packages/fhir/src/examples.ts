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
