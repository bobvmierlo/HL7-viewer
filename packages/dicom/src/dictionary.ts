export interface DicomDictionary {
  edition: string;
  /** `GGGGEEEE`, with `x` for any digit → [VR, VM, name, 1 when retired]. */
  tags: Record<string, [vr: string, vm: string, name: string, retired?: 1]>;
  uids: Record<string, string>;
}

let loading: Promise<DicomDictionary> | undefined;

/** The DICOM data dictionary: a static asset of the site itself, like the HL7 v2 definitions. */
export function loadDicomDictionary(): Promise<DicomDictionary> {
  loading ??= import('../data/dictionary.json').then(
    (m) => m.default as unknown as DicomDictionary,
  );
  return loading;
}

export interface TagDef {
  vr: string;
  vm: string;
  name: string;
  retired: boolean;
}

const patterns = new WeakMap<DicomDictionary, [RegExp, string][]>();

/** The key of a tag in the dictionary: itself, or its repeating group such as `60xx0010`. */
export function tagKey(dict: DicomDictionary, tag: string): string | undefined {
  let key: string | undefined = Object.hasOwn(dict.tags, tag) ? tag : undefined;
  if (!key) {
    // Repeating groups such as 60xx (overlays).
    let list = patterns.get(dict);
    if (!list) {
      list = Object.keys(dict.tags)
        .filter((t) => t.includes('x'))
        .map((t) => [new RegExp(`^${t.replaceAll('x', '[0-9A-F]')}$`), t]);
      patterns.set(dict, list);
    }
    key = list.find(([re]) => re.test(tag))?.[1];
  }
  return key;
}

export function lookupTag(dict: DicomDictionary, tag: string): TagDef | undefined {
  const key = tagKey(dict, tag);
  if (!key) {
    if (tag.endsWith('0000')) return { vr: 'UL', vm: '1', name: 'Group Length', retired: true };
    return undefined;
  }
  const [vr, vm, name, retired] = dict.tags[key]!;
  return { vr, vm, name, retired: !!retired };
}
