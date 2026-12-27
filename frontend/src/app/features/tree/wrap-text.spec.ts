import { wrapText } from './wrap-text';

const measure = (text: string) => text.length;

describe('wrapText', () => {
  it('keeps short names on one line and wraps longer ones', () => {
    expect(wrapText('Sita', 10, 2, measure)).toEqual(['Sita']);
    expect(wrapText('Ram Prasad Singh', 10, 2, measure)).toEqual(['Ram Prasad', 'Singh']);
  });

  it('marks what had to be left out', () => {
    expect(wrapText('Ram Prasad Singh Kamalpuri', 10, 2, measure)).toEqual(['Ram Prasad', 'Singh…']);
    expect(wrapText('Venkatanarasimha', 10, 2, measure)).toEqual(['Venkatana…']);
  });

  it('never splits a Hindi letter from its vowel sign', () => {
    expect(wrapText('किकिकि', 4, 1, measure)).toEqual(['कि…']);
  });
});
