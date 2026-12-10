/**
 * Service segments (ISO 9735, syntax versions 1–4). Names and formats follow the syntax
 * standard; the 3i specification and the Nictiz guides use the same segments.
 */
import { segment } from './dsl.js';
import type { EdiSegmentDef } from './types.js';

const SYNTAX_IDS =
  'UNOA=Niveau A (hoofdletters);UNOB=Niveau B;UNOC=Latin-1 (ISO 8859-1);UNOD=ISO 8859-2;UNOE=ISO 8859-5;UNOF=ISO 8859-7;UNOW=UTF-8;UNOY=ISO 10646-1';

const UNB_3 = segment(
  'UNB',
  'Interchange header',
  `
S001 Syntax identifier M
 0001 Syntax identifier a4 M {${SYNTAX_IDS}}
 0002 Syntax version number n1 M {1=Versie 1;2=Versie 2;3=Versie 3;4=Versie 4}
S002 Interchange sender M
 0004 Sender identification an..35 M
 0007 Partner identification code qualifier an..4 C
 0008 Address for reverse routing an..14 C
S003 Interchange recipient M
 0010 Recipient identification an..35 M
 0007 Partner identification code qualifier an..4 C
 0014 Routing address an..14 C
S004 Date/time of preparation M
 0017 Date n6 M # JJMMDD
 0019 Time n4 M # UUMM
0020 Interchange control reference an..14 M
S005 Recipient's reference, password C
 0022 Recipient's reference/password an..14 M
 0025 Recipient's reference/password qualifier an2 C
0026 Application reference an..14 C
0029 Processing priority code a1 C
0031 Acknowledgement request n1 C {1=Ontvangstbevestiging gevraagd}
0032 Communications agreement identification an..35 C
0035 Test indicator n1 C {1=Testinterchange}
`,
);

const UNB_4 = segment(
  'UNB',
  'Interchange header',
  `
S001 Syntax identifier M
 0001 Syntax identifier a4 M {${SYNTAX_IDS}}
 0002 Syntax version number an1 M {1=Versie 1;2=Versie 2;3=Versie 3;4=Versie 4}
 0080 Service code list directory version number an..6 C
 0133 Character encoding, coded an..3 C
S002 Interchange sender M
 0004 Interchange sender identification an..35 M
 0007 Identification code qualifier an..4 C
 0008 Interchange sender internal identification an..35 C
 0042 Interchange sender internal sub-identification an..35 C
S003 Interchange recipient M
 0010 Interchange recipient identification an..35 M
 0007 Identification code qualifier an..4 C
 0014 Interchange recipient internal identification an..35 C
 0046 Interchange recipient internal sub-identification an..35 C
S004 Date and time of preparation M
 0017 Date n8 M # EEJJMMDD
 0019 Time n4 M # UUMM
0020 Interchange control reference an..14 M
S005 Recipient reference/password details C
 0022 Recipient reference/password an..14 M
 0025 Recipient reference/password qualifier an2 C
0026 Application reference an..14 C
0029 Processing priority code a1 C
0031 Acknowledgement request n1 C {1=Ontvangstbevestiging gevraagd}
0032 Interchange agreement identifier an..35 C
0035 Test indicator n1 C {1=Testinterchange}
`,
);

export const UNH = segment(
  'UNH',
  'Message header',
  `
0062 Message reference number an..14 M
S009 Message identifier M
 0065 Message type an..6 M
 0052 Message version number an..3 M
 0054 Message release number an..3 M
 0051 Controlling agency an..2 M {UN=UN/CEFACT;IT=Nederlandse zorgberichten (niet op UNSM gebaseerd);OZ=OZIS}
 0057 Association assigned code an..6 C
 0110 Code list directory version number an..6 C
 0113 Message type sub-function identification an..6 C
0068 Common access reference an..35 C
S010 Status of the transfer C
 0070 Sequence of transfers n..2 M
 0073 First and last transfer a1 C {C=Creation (eerste);F=Final (laatste)}
`,
);

export const UNT = segment(
  'UNT',
  'Message trailer',
  `
0074 Number of segments in a message n..6 M # inclusief UNH en UNT
0062 Message reference number an..14 M # gelijk aan UNH
`,
);

export const UNZ = segment(
  'UNZ',
  'Interchange trailer',
  `
0036 Interchange control count n..6 M # aantal berichten (of groepen)
0020 Interchange control reference an..14 M # gelijk aan UNB
`,
);

export const UNG = segment(
  'UNG',
  'Functional group header',
  `
0038 Message group identification an..6 M
S006 Application sender identification M
 0040 Application sender identification an..35 M
 0007 Identification code qualifier an..4 C
S007 Application recipient identification M
 0044 Application recipient identification an..35 M
 0007 Identification code qualifier an..4 C
S004 Date and time of preparation M
 0017 Date n6 M
 0019 Time n4 M
0048 Group reference number an..14 M
0051 Controlling agency an..2 M
S008 Message version M
 0052 Message version number an..3 M
 0054 Message release number an..3 M
 0057 Association assigned code an..6 C
0058 Application password an..14 C
`,
);

export const UNE = segment(
  'UNE',
  'Functional group trailer',
  `
0060 Number of messages n..6 M
0048 Group reference number an..14 M
`,
);

/** Service segments for a syntax version (from UNB). */
export function serviceSegments(syntaxVersion: string): Record<string, EdiSegmentDef> {
  return { UNB: syntaxVersion === '4' ? UNB_4 : UNB_3, UNH, UNT, UNZ, UNG, UNE };
}
