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
