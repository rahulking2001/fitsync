import type { NewProfile, Theme } from '../auth/profile';

interface Props {
  value: NewProfile;
  onChange: (value: NewProfile) => void;
}

export function PreferenceFields({ value, onChange }: Props) {
  const { preferences } = value;
  return (
    <>
      <label>
        Display name
        <input
          name="displayName"
          required
          maxLength={50}
          pattern=".*\S.*"
          autoComplete="nickname"
          value={value.displayName}
          onChange={(e) => onChange({ ...value, displayName: e.target.value })}
        />
      </label>
      <label>
        Daily water goal (ml)
        <input
          name="waterGoalMl"
          type="number"
          required
          min={250}
          max={10000}
          step={50}
          value={preferences.waterGoalMl || ''}
          onChange={(e) =>
            onChange({
              ...value,
              preferences: { ...preferences, waterGoalMl: Math.round(Number(e.target.value)) },
            })
          }
        />
      </label>
      <label>
        Appearance
        <select
          name="theme"
          value={preferences.theme}
          onChange={(e) =>
            onChange({ ...value, preferences: { ...preferences, theme: e.target.value as Theme } })
          }
        >
          <option value="system">Match my device</option>
          <option value="light">Light</option>
          <option value="dark">Dark</option>
        </select>
      </label>
    </>
  );
}
