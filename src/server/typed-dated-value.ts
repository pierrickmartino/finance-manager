import { BASE_CURRENCY } from '@/lib/currency';
import { parseAmount } from '@/lib/format/parse-amount';
import { capitalized } from '@/lib/text';
import { formText } from './actions';
import { getRequestDisplaySettings } from './formatter';
import type { DatedValueInput } from './services/dated-values';
import { ValidationError } from './services/errors';

/**
 * The dated value typed in a form (`date`, `amount`): its amount in CHF, in the user's number
 * format. `noun` names it in what a refusal says, as the form does: "Valuation", "value".
 */
export async function typedDatedValue(formData: FormData, noun: string): Promise<DatedValueInput> {
  const label = capitalized(noun);
  const { numberFormat } = await getRequestDisplaySettings();
  const text = formText(formData, 'amount').trim();
  if (text === '') {
    const message = `${label} is required`;
    throw new ValidationError(message, { amountMinor: message });
  }
  const amountMinor = parseAmount(text, numberFormat, BASE_CURRENCY);
  if (amountMinor === null) {
    const message = `${label} "${text}" is not a number`;
    throw new ValidationError(message, { amountMinor: message });
  }
  return { date: formText(formData, 'date'), amountMinor };
}
