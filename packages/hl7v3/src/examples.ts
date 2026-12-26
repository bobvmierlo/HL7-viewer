/** Example documents for tests and the examples menu. All data is fictitious (test BSN). */
export const EXAMPLE_CDA = `<?xml version="1.0" encoding="UTF-8"?>
<ClinicalDocument xmlns="urn:hl7-org:v3" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">
  <typeId root="2.16.840.1.113883.1.3" extension="POCD_HD000040"/>
  <id root="2.16.840.1.113883.19.5" extension="BRIEF-0001"/>
  <code code="34133-9" displayName="Summary of episode note" codeSystem="2.16.840.1.113883.6.1" codeSystemName="LOINC"/>
  <title>Specialistenbrief cardiologie</title>
  <effectiveTime value="20261209143000+0100"/>
  <confidentialityCode code="N" displayName="normal" codeSystem="2.16.840.1.113883.5.25"/>
  <languageCode code="nl-NL"/>
  <recordTarget>
    <patientRole>
      <id root="2.16.840.1.113883.2.4.6.3" extension="999999990"/>
      <id root="2.16.840.1.113883.19.5.1" extension="0123456"/>
      <addr use="HP">
        <streetName>Dorpsstraat</streetName>
        <houseNumber>12</houseNumber>
        <postalCode>1234AB</postalCode>
        <city>Ergens</city>
      </addr>
      <telecom use="HP" value="tel:+31201234567"/>
      <patient>
        <name>
          <given>Jan</given>
          <prefix qualifier="VV">de </prefix>
          <family>Vries</family>
        </name>
        <administrativeGenderCode code="M" displayName="Man" codeSystem="2.16.840.1.113883.5.1"/>
        <birthTime value="19800101"/>
      </patient>
    </patientRole>
  </recordTarget>
  <author>
    <time value="20261209143000+0100"/>
    <assignedAuthor>
      <id root="2.16.840.1.113883.2.4.6.1" extension="12345678"/>
      <assignedPerson>
        <name><prefix qualifier="AC">dr. </prefix><given>A.</given><family>Cardioloog</family></name>
      </assignedPerson>
      <representedOrganization>
        <name>Voorbeeldziekenhuis</name>
      </representedOrganization>
    </assignedAuthor>
  </author>
  <custodian>
    <assignedCustodian>
      <representedCustodianOrganization>
        <id root="2.16.528.1.1007.3.3" extension="00000001"/>
        <name>Voorbeeldziekenhuis</name>
      </representedCustodianOrganization>
    </assignedCustodian>
  </custodian>
  <component>
    <structuredBody>
      <component>
        <section>
          <code code="10164-2" displayName="History of present illness" codeSystem="2.16.840.1.113883.6.1"/>
          <title>Anamnese</title>
          <text>
            <paragraph>Sinds twee weken <content styleCode="Bold">kortademig</content> bij inspanning.</paragraph>
            <list>
              <item>Geen pijn op de borst</item>
              <item>Geen koorts</item>
            </list>
          </text>
        </section>
      </component>
      <component>
        <section>
          <code code="8716-3" displayName="Vital signs" codeSystem="2.16.840.1.113883.6.1"/>
          <title>Metingen</title>
          <text>
            <table>
              <thead><tr><th>Meting</th><th>Waarde</th></tr></thead>
              <tbody>
                <tr><td>Bloeddruk systolisch</td><td>142 mmHg</td></tr>
                <tr><td>Hartfrequentie</td><td>78 /min</td></tr>
              </tbody>
            </table>
          </text>
          <entry>
            <observation classCode="OBS" moodCode="EVN">
              <code code="8480-6" displayName="Systolic blood pressure" codeSystem="2.16.840.1.113883.6.1"/>
              <statusCode code="completed"/>
              <effectiveTime value="20261209140500+0100"/>
              <value xsi:type="PQ" value="142" unit="mm[Hg]"/>
            </observation>
          </entry>
        </section>
      </component>
    </structuredBody>
  </component>
</ClinicalDocument>
`;

export const EXAMPLE_V3 = `<?xml version="1.0" encoding="UTF-8"?>
<soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/">
  <soap:Body>
    <PRPA_IN201305UV02 xmlns="urn:hl7-org:v3" ITSVersion="XML_1.0">
      <id root="2.16.840.1.113883.19.5" extension="MSG-0001"/>
      <creationTime value="20261209101500"/>
      <interactionId root="2.16.840.1.113883.1.6" extension="PRPA_IN201305UV02"/>
      <processingCode code="T"/>
      <processingModeCode code="T"/>
      <acceptAckCode code="AL"/>
      <receiver typeCode="RCV">
        <device classCode="DEV" determinerCode="INSTANCE">
          <id root="2.16.528.1.1007.3.2" extension="00000002"/>
          <name>Patiëntindex</name>
        </device>
      </receiver>
      <sender typeCode="SND">
        <device classCode="DEV" determinerCode="INSTANCE">
          <id root="2.16.528.1.1007.3.2" extension="00000001"/>
          <name>EPD</name>
        </device>
      </sender>
      <controlActProcess classCode="CACT" moodCode="EVN">
        <queryByParameter>
          <queryId root="2.16.840.1.113883.19.5.2" extension="Q-0001"/>
          <statusCode code="new"/>
          <parameterList>
            <livingSubjectBirthTime>
              <value value="19800101"/>
            </livingSubjectBirthTime>
            <livingSubjectName>
              <value><family>Vries</family><given>Jan</given></value>
            </livingSubjectName>
          </parameterList>
        </queryByParameter>
      </controlActProcess>
    </PRPA_IN201305UV02>
  </soap:Body>
</soap:Envelope>
`;

export const EXAMPLE_CDA_RADIOLOGY = `<?xml version="1.0" encoding="UTF-8"?>
<ClinicalDocument xmlns="urn:hl7-org:v3">
  <typeId root="2.16.840.1.113883.1.3" extension="POCD_HD000040"/>
  <id root="2.16.840.1.113883.19.5" extension="VERSLAG-0001"/>
  <code code="18748-4" displayName="Diagnostic imaging study" codeSystem="2.16.840.1.113883.6.1" codeSystemName="LOINC"/>
  <title>Radiologieverslag CT thorax</title>
  <effectiveTime value="20261210112000+0100"/>
  <confidentialityCode code="N" displayName="normal" codeSystem="2.16.840.1.113883.5.25"/>
  <languageCode code="nl-NL"/>
  <recordTarget>
    <patientRole>
      <id root="2.16.840.1.113883.2.4.6.3" extension="999999990"/>
      <patient>
        <name>
          <given>Jan</given>
          <prefix qualifier="VV">de </prefix>
          <family>Vries</family>
        </name>
        <administrativeGenderCode code="M" displayName="Man" codeSystem="2.16.840.1.113883.5.1"/>
        <birthTime value="19800101"/>
      </patient>
    </patientRole>
  </recordTarget>
  <author>
    <time value="20261210112000+0100"/>
    <assignedAuthor>
      <id root="2.16.840.1.113883.2.4.6.1" extension="12345678"/>
      <assignedPerson>
        <name><given>R.</given><family>Radioloog</family></name>
      </assignedPerson>
      <representedOrganization>
        <name>Voorbeeldziekenhuis</name>
      </representedOrganization>
    </assignedAuthor>
  </author>
  <custodian>
    <assignedCustodian>
      <representedCustodianOrganization>
        <id root="2.16.528.1.1007.3.3" extension="00000001"/>
        <name>Voorbeeldziekenhuis</name>
      </representedCustodianOrganization>
    </assignedCustodian>
  </custodian>
  <inFulfillmentOf>
    <order>
      <id root="2.16.840.1.113883.19.5.3" extension="PLC789"/>
    </order>
  </inFulfillmentOf>
  <component>
    <structuredBody>
      <component>
        <section>
          <title>Klinische gegevens</title>
          <text><paragraph>Hoesten sinds 3 weken.</paragraph></text>
        </section>
      </component>
      <component>
        <section>
          <code code="18782-3" displayName="Radiology Study observation (narrative)" codeSystem="2.16.840.1.113883.6.1"/>
          <title>Bevindingen</title>
          <text>
            <list>
              <item>Normale hartgrootte</item>
              <item>Geen consolidaties</item>
              <item>Geen pleuravocht</item>
            </list>
          </text>
        </section>
      </component>
      <component>
        <section>
          <code code="19005-8" displayName="Radiology Imaging study [Impression] (narrative)" codeSystem="2.16.840.1.113883.6.1"/>
          <title>Conclusie</title>
          <text><paragraph>Geen afwijkingen die de klachten verklaren.</paragraph></text>
        </section>
      </component>
    </structuredBody>
  </component>
</ClinicalDocument>
`;

/** Header of an answer to EXAMPLE_V3: sender and receiver have changed places. */
const answerHeader = (
  interaction: string,
  id: string,
  time: string,
) => `<id root="2.16.840.1.113883.19.5" extension="${id}"/>
  <creationTime value="${time}"/>
  <interactionId root="2.16.840.1.113883.1.6" extension="${interaction}"/>
  <processingCode code="T"/>
  <processingModeCode code="T"/>
  <acceptAckCode code="NE"/>
  <receiver typeCode="RCV">
    <device classCode="DEV" determinerCode="INSTANCE">
      <id root="2.16.528.1.1007.3.2" extension="00000001"/>
      <name>EPD</name>
    </device>
  </receiver>
  <sender typeCode="SND">
    <device classCode="DEV" determinerCode="INSTANCE">
      <id root="2.16.528.1.1007.3.2" extension="00000002"/>
      <name>Patiëntindex</name>
    </device>
  </sender>`;

export const EXAMPLE_V3_RESPONSE = `<?xml version="1.0" encoding="UTF-8"?>
<PRPA_IN201306UV02 xmlns="urn:hl7-org:v3" ITSVersion="XML_1.0">
  ${answerHeader('PRPA_IN201306UV02', 'MSG-0002', '20261209101501')}
  <acknowledgement>
    <typeCode code="AA"/>
    <targetMessage>
      <id root="2.16.840.1.113883.19.5" extension="MSG-0001"/>
    </targetMessage>
  </acknowledgement>
  <controlActProcess classCode="CACT" moodCode="EVN">
    <subject typeCode="SUBJ">
      <registrationEvent classCode="REG" moodCode="EVN">
        <statusCode code="active"/>
        <subject1 typeCode="SBJ">
          <patient classCode="PAT">
            <id root="2.16.840.1.113883.2.4.6.3" extension="999999990"/>
            <id root="2.16.840.1.113883.19.5.1" extension="0123456"/>
            <statusCode code="active"/>
            <patientPerson classCode="PSN" determinerCode="INSTANCE">
              <name>
                <given>Jan</given>
                <prefix qualifier="VV">de </prefix>
                <family>Vries</family>
              </name>
              <administrativeGenderCode code="M" codeSystem="2.16.840.1.113883.5.1"/>
              <birthTime value="19800101"/>
            </patientPerson>
          </patient>
        </subject1>
      </registrationEvent>
    </subject>
    <queryAck>
      <queryId root="2.16.840.1.113883.19.5.2" extension="Q-0001"/>
      <queryResponseCode code="OK"/>
    </queryAck>
  </controlActProcess>
</PRPA_IN201306UV02>
`;

export const EXAMPLE_V3_ACK = `<?xml version="1.0" encoding="UTF-8"?>
<MCCI_IN000002UV01 xmlns="urn:hl7-org:v3" ITSVersion="XML_1.0">
  ${answerHeader('MCCI_IN000002UV01', 'MSG-0003', '20261209101502')}
  <acknowledgement>
    <typeCode code="CE"/>
    <targetMessage>
      <id root="2.16.840.1.113883.19.5" extension="MSG-0001"/>
    </targetMessage>
    <acknowledgementDetail typeCode="E">
      <text>Ontvanger is niet bereikbaar</text>
    </acknowledgementDetail>
  </acknowledgement>
</MCCI_IN000002UV01>
`;
