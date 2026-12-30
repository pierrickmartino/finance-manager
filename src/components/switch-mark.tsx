/**
 * What a switch looks like, for the button that is one (`role="switch"`, which wears `touch-target`
 * and says its state): `ink-soft` with the thumb at the right when on, hollow when off. On is its
 * resting state, so it leaves the accent to what is chosen (ADR-0064).
 */
export function SwitchMark({ isOn }: { isOn: boolean }) {
  return (
    <span
      aria-hidden
      className={`flex h-5 w-9 shrink-0 items-center rounded-full border px-1 transition-colors duration-(--motion-duration-state) ${isOn ? 'border-ink-soft bg-ink-soft' : 'border-muted bg-surface'}`}
    >
      <span
        className={`size-3 rounded-full transition-transform duration-(--motion-duration-state) motion-reduce:transition-none ${isOn ? 'translate-x-3.5 bg-paper' : 'bg-muted'}`}
      />
    </span>
  );
}
