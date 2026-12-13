/** A question asked only when one field of the form holds a given value. */
export interface ConfirmByValue {
  /** The field whose chosen value decides the question. */
  field: string;
  /** The question for each value that needs one; any other value asks nothing. */
  messages: Readonly<Record<string, string>>;
}

export interface ConfirmOptions {
  /** Asked before every submit. */
  confirmMessage?: string;
  /** Asked for the chosen value, in place of `confirmMessage` when it names one. */
  confirmByValue?: ConfirmByValue;
}

/** What to ask before submitting the form as it stands; null when nothing needs asking. */
export function confirmationFor(options: ConfirmOptions, form: FormData): string | null {
  const { confirmMessage, confirmByValue } = options;
  if (confirmByValue) {
    const value = form.get(confirmByValue.field);
    const message = typeof value === 'string' ? confirmByValue.messages[value] : undefined;
    if (message) return message;
  }
  return confirmMessage ?? null;
}
