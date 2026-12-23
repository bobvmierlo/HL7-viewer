import { describe, expect, it } from 'vitest';
import { detectFormat } from './format.js';

describe('detectFormat', () => {
  it('detects HL7 v2 messages', () => {
    expect(detectFormat('MSH|^~\\&|APP|FAC|||20261209||ADT^A01|1|P|2.5.1')).toBe('hl7v2');
  });

  it('accepts BOM, MLLP framing and leading whitespace', () => {
    expect(detectFormat('﻿\u000b  \r\nMSH|^~\\&|A')).toBe('hl7v2');
  });

  it('accepts non-standard field separators', () => {
    expect(detectFormat('MSH#^~\\&#APP')).toBe('hl7v2');
  });

  it('detects batches', () => {
    expect(detectFormat('FHS|^~\\&|X\rBHS|^~\\&|X\rMSH|^~\\&|X')).toBe('hl7v2');
  });

  it('detects HL7 v2 after a log prefix', () => {
    expect(detectFormat('2026-12-09 10:00:01 INFO received: MSH|^~\\&|APP')).toBe('hl7v2');
  });

  it('detects FHIR JSON and XML', () => {
    expect(detectFormat('{\n "resourceType": "Patient"\n}')).toBe('fhir-json');
    expect(detectFormat('<Patient xmlns="http://hl7.org/fhir"></Patient>')).toBe('fhir-xml');
  });

  it('detects CDA and HL7 v3, also in a SOAP envelope or with a prefix', () => {
    expect(detectFormat('<?xml version="1.0"?><ClinicalDocument xmlns="urn:hl7-org:v3"/>')).toBe(
      'hl7v3',
    );
    expect(
      detectFormat('<s:Envelope xmlns:s="urn:s"><v3:X xmlns:v3="urn:hl7-org:v3"/></s:Envelope>'),
    ).toBe('hl7v3');
    expect(detectFormat('<f:Patient xmlns:f="http://hl7.org/fhir"/>')).toBe('fhir-xml');
    expect(detectFormat('<ADT_A01 xmlns="urn:hl7-org:v2xml"/>')).toBe('unknown');
  });

  it('detects UN/EDIFACT interchanges and messages', () => {
    expect(detectFormat("UNA:+.? 'UNB+UNOA:1+A+B+261210:1015+1'")).toBe('edifact');
    expect(detectFormat("\uFEFF\nUNB+UNOC:3+A+B+261210:1015+1'")).toBe('edifact');
    expect(detectFormat("UNH+1+MEDLAB:1'")).toBe('edifact');
    expect(detectFormat('UNHAPPY')).toBe('unknown');
  });

  it('returns unknown for other input', () => {
    expect(detectFormat('')).toBe('unknown');
    expect(detectFormat('hello world')).toBe('unknown');
    expect(detectFormat('{"foo": 1}')).toBe('unknown');
  });
});
