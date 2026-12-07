import { describe, expect, test } from 'vitest';
import { z } from 'zod';
import { parseInput, ValidationError } from './errors';

const schema = z.object({
  name: z.string().min(1, 'Name is required'),
  amount: z.int('Amount must be whole'),
  nested: z.object({ code: z.string().min(2, 'Code is too short') }).optional(),
});

function rejectionOf(input: unknown): ValidationError {
  try {
    parseInput(schema, input);
  } catch (error: unknown) {
    if (error instanceof ValidationError) return error;
  }
  throw new Error('expected a ValidationError');
}

describe('parseInput', () => {
  test('returns the parsed input when it is valid', () => {
    expect(parseInput(schema, { name: 'A', amount: 1 })).toEqual({ name: 'A', amount: 1 });
  });

  test('joins every message, and names the field each belongs to', () => {
    const error = rejectionOf({ name: '', amount: 1.5 });
    expect(error.message).toBe('Name is required; Amount must be whole');
    expect(error.fieldErrors).toEqual({ name: 'Name is required', amount: 'Amount must be whole' });
  });

  test('files a nested message under its top-level field', () => {
    expect(rejectionOf({ name: 'A', amount: 1, nested: { code: 'x' } }).fieldErrors).toEqual({
      nested: 'Code is too short',
    });
  });

  test('keeps the first message of a field that fails twice', () => {
    const twice = z.object({ code: z.string().min(2, 'Too short').regex(/\d/, 'Needs a digit') });
    try {
      parseInput(twice, { code: 'x' });
    } catch (error: unknown) {
      expect((error as ValidationError).fieldErrors).toEqual({ code: 'Too short' });
    }
  });
});

describe('ValidationError', () => {
  test('has no field errors unless given', () => {
    expect(new ValidationError('Nope').fieldErrors).toBeUndefined();
    expect(new ValidationError('Nope', { name: 'Nope' }).fieldErrors).toEqual({ name: 'Nope' });
  });
});
