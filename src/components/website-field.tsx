import type { ReactElement } from 'react';
import { TextField } from './form';

interface WebsiteFieldProps {
  /** Shown while blank: "ubs.com". */
  placeholder: string;
  website?: string | null;
}

/** The website of a Bank or a Payee, where its logo comes from (ADR-0026); blank for none. */
export function WebsiteField({ placeholder, website }: WebsiteFieldProps): ReactElement {
  return (
    <div className="flex flex-col gap-1">
      <TextField
        label="Website (optional)"
        name="website"
        inputMode="url"
        placeholder={placeholder}
        autoComplete="off"
        defaultValue={website ?? ''}
      />
      <p className="text-xs text-muted">
        Its logo is the site&apos;s own icon, fetched from the site by this app. Leave blank to show
        its initials.
      </p>
    </div>
  );
}
