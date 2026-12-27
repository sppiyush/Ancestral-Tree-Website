import { FormBuilder } from '@angular/forms';
import { dateForm, readDate } from './date-field';
import { UNKNOWN_DATE } from './family';

const forms = new FormBuilder().nonNullable;
const form = (kind: string, year = '', month = '', day = '') => {
  const result = dateForm(forms);
  result.setValue({ kind, year, month, day });
  return result;
};

describe('date field', () => {
  it('reads a blank year as unknown', () => {
    expect(readDate(form('YEAR'))).toEqual(UNKNOWN_DATE);
    expect(form('APPROXIMATE').valid).toBe(true);
  });

  it('keeps only what was entered', () => {
    expect(readDate(form('APPROXIMATE', '1920'))).toEqual({ year: 1920, month: null, day: null, precision: 'APPROXIMATE' });
    expect(readDate(form('EXACT', '1950', '3'))).toEqual({ year: 1950, month: 3, day: null, precision: 'EXACT' });
    expect(readDate(form('EXACT', '1950')).precision).toBe('YEAR');
  });

  it('ignores a day and month left over after switching to year only', () => {
    expect(readDate(form('YEAR', '1950', '3', '9'))).toEqual({ year: 1950, month: null, day: null, precision: 'YEAR' });
  });

  it('refuses dates that do not exist or are incomplete', () => {
    expect(form('EXACT', '1950', '2', '30').errors).toEqual({ noSuchDate: true });
    expect(form('EXACT', '1950', '', '3').errors).toEqual({ monthNeeded: true });
    expect(form('EXACT', '', '3').errors).toEqual({ yearNeeded: true });
    expect(form('YEAR', '50').errors).toEqual({ year: true });
    expect(form('EXACT', '2000', '2', '29').valid).toBe(true);
  });
});
