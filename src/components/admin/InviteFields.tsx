export const inputCls =
  "w-full rounded-xl border border-border/10 bg-surface-2 px-3 py-2.5 text-base text-fg outline-none placeholder:text-fg-muted focus:border-brand focus:ring-2 focus:ring-brand/30";
export const labelCls = "mb-1.5 block text-xs font-semibold text-fg-muted";
export const primaryBtn =
  "press w-full rounded-xl bg-brand-solid py-2.5 text-sm font-bold text-on-brand disabled:opacity-60";
export const secondaryBtn = "press w-full rounded-xl bg-fg/10 py-2.5 text-sm font-semibold text-fg disabled:opacity-60";

/** Select value meaning "leave the expiry as it is" when editing. */
export const KEEP = "keep";
/** Select value for no limit / no expiry (sent to the API as null). */
export const NONE = "none";

const USE_CHOICES = [1, 2, 5, 10, 25];
const DAY_CHOICES = [1, 7, 30, 90];

export function toApiNumber(value: string): number | null {
  return value === NONE ? null : Number(value);
}

interface FieldsProps {
  label: string;
  uses: string;
  expiry: string;
  /** When editing, offer leaving the current expiry in place. */
  canKeepExpiry?: boolean;
  onLabel: (v: string) => void;
  onUses: (v: string) => void;
  onExpiry: (v: string) => void;
}

export default function InviteFields({ label, uses, expiry, canKeepExpiry, onLabel, onUses, onExpiry }: FieldsProps) {
  // A limit set through the API may not be one of the presets; keep it selectable.
  const useChoices =
    uses === NONE || USE_CHOICES.includes(Number(uses)) ? USE_CHOICES : [...USE_CHOICES, Number(uses)].sort((a, b) => a - b);

  return (
    <>
      <div>
        <label htmlFor="invite-label" className={labelCls}>
          Who is it for (optional)
        </label>
        <input
          id="invite-label"
          autoComplete="off"
          maxLength={60}
          value={label}
          onChange={(e) => onLabel(e.target.value)}
          className={inputCls}
        />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label htmlFor="invite-uses" className={labelCls}>
            People
          </label>
          <select id="invite-uses" value={uses} onChange={(e) => onUses(e.target.value)} className={inputCls}>
            {useChoices.map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
            <option value={NONE}>No limit</option>
          </select>
        </div>
        <div>
          <label htmlFor="invite-expiry" className={labelCls}>
            Expires
          </label>
          <select id="invite-expiry" value={expiry} onChange={(e) => onExpiry(e.target.value)} className={inputCls}>
            {canKeepExpiry && <option value={KEEP}>Unchanged</option>}
            {DAY_CHOICES.map((n) => (
              <option key={n} value={n}>
                In {n} day{n === 1 ? "" : "s"}
              </option>
            ))}
            <option value={NONE}>Never</option>
          </select>
        </div>
      </div>
    </>
  );
}
