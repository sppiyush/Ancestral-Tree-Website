import en from './en.json';
import hi from './hi.json';

function flatten(value: object, prefix = ''): Map<string, string> {
  const result = new Map<string, string>();
  for (const [key, child] of Object.entries(value)) {
    if (typeof child === 'string') {
      result.set(prefix + key, child);
    } else {
      flatten(child, `${prefix}${key}.`).forEach((text, name) => result.set(name, text));
    }
  }
  return result;
}

const placeholders = (text?: string) => [...(text ?? '').matchAll(/{{\w+}}/g)].map(String).sort();

describe('translations', () => {
  const english = flatten(en);
  const hindi = flatten(hi);
  hindi.delete('_status');

  it('has the same messages in English and Hindi', () => {
    expect([...hindi.keys()].sort()).toEqual([...english.keys()].sort());
  });

  it('keeps the same placeholders', () => {
    for (const [key, text] of english) {
      expect(placeholders(hindi.get(key)), key).toEqual(placeholders(text));
    }
  });
});
