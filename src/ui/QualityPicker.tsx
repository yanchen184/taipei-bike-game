import { quality, useQuality, type QualitySetting, type Tier } from '../render/realistic/quality'

const TIER_LABELS: Record<Tier, string> = { high: '高', medium: '中', low: '低' }

/** 寫實街景的畫質；自動時顯示目前降到哪一級 */
export function QualityPicker() {
  const { setting, tier } = useQuality()
  return (
    <label className="flex min-h-11 items-center gap-2 text-sm text-stone-700">
      畫質
      <select
        data-testid="quality-select"
        value={setting}
        onChange={(e) => quality.choose(e.target.value as QualitySetting)}
        className="min-h-11 rounded-lg border border-stone-300 bg-white px-2 text-base"
      >
        <option value="auto">自動{setting === 'auto' && `（目前：${TIER_LABELS[tier]}）`}</option>
        {(['high', 'medium', 'low'] as const).map((t) => (
          <option key={t} value={t}>
            {TIER_LABELS[t]}
          </option>
        ))}
      </select>
    </label>
  )
}
