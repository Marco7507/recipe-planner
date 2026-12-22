import { useState } from 'react'
import { Link } from 'react-router'
import { useStatisticsService } from '../container-context'
import { StatisticsPeriod } from '../../domain/services/compute-statistics'
import { BarChart3 } from 'lucide-react'
import { Chip } from '../components/chip'
import { EmptyState, Screen } from '../components/layout'
import { StatBar, StatCard } from '../components/stat-bar'
import { formatMonth, formatRelativeDate } from '../format/date'
import { formatNumber } from '../format/quantity'
import { formatTag } from '../format/tag-label'
import { fr } from '../i18n/fr'
import { useSubscribable } from '../hooks/use-subscribable'
import { TestId } from '../test-ids'

/** Stats (SPEC.md §8.5) — the six statistics of §5.10. */

const PERIODS: readonly (readonly [StatisticsPeriod, string])[] = [
  [StatisticsPeriod.ThreeMonths, fr.stats.period3Months],
  [StatisticsPeriod.TwelveMonths, fr.stats.period12Months],
  [StatisticsPeriod.AllTime, fr.stats.periodAll],
]

const PERCENT = new Intl.NumberFormat('fr-FR', { style: 'percent', maximumFractionDigits: 0 })

export function StatsPage() {
  const statistics = useStatisticsService()
  const [period, setPeriod] = useState<StatisticsPeriod>(StatisticsPeriod.TwelveMonths)
  const stats = useSubscribable(() => statistics.observeStatistics(period), [statistics, period])

  const data = stats.data
  const now = Date.now()
  // Every recipe has a "last cooked" entry, the never-cooked ones with no
  // date: only the dated ones are something to show.
  const cooked = (data?.lastCooked ?? []).filter((entry) => entry.at !== null)
  const hasAnything =
    (data?.topSelected.length ?? 0) > 0 ||
    cooked.length > 0 ||
    (data?.topPurchasedIngredients.length ?? 0) > 0

  const topCount = data?.topSelected[0]?.count ?? 1
  const topIngredient = data?.topPurchasedIngredients[0]?.count ?? 1
  const topDiversity = Math.max(1, ...(data?.monthlyDiversity ?? []).map((m) => m.distinctRecipes))

  return (
    <Screen
      title={fr.stats.title}
      sticky={
        <div className="flex gap-2 px-4 pb-3">
          {PERIODS.map(([value, label]) => (
            <Chip
              key={value}
              selected={period === value}
              onClick={() => setPeriod(value)}
              className="flex-1 justify-center"
            >
              {label}
            </Chip>
          ))}
        </div>
      }
    >
      {data && !hasAnything ? (
        <EmptyState icon={<BarChart3 size={26} />} title={fr.stats.empty} />
      ) : null}

      {(data?.topSelected.length ?? 0) > 0 ? (
        <StatCard title={fr.stats.topSelected} testId={TestId.StatsTopSelected}>
          <ul>
            {data?.topSelected.map((entry, index) => (
              <StatBar
                key={entry.recipe.id}
                index={index}
                label={entry.recipe.name}
                value={fr.stats.times(entry.count)}
                ratio={entry.count / topCount}
              />
            ))}
          </ul>
        </StatCard>
      ) : null}

      {(data?.neverCooked.length ?? 0) > 0 ? (
        <StatCard title={fr.stats.neverCooked} hint={fr.stats.neverCookedHint}>
          <ul className="flex flex-wrap gap-2">
            {data?.neverCooked.slice(0, 20).map((recipe) => (
              <li key={recipe.id}>
                <Link
                  to={`/recipes/${recipe.id}`}
                  className="block rounded-full border border-line bg-surface-sunken px-3 py-2 text-sm hover:border-accent hover:text-accent"
                >
                  {recipe.name}
                </Link>
              </li>
            ))}
          </ul>
        </StatCard>
      ) : null}

      {cooked.length > 0 ? (
        <StatCard title={fr.stats.lastCooked} testId={TestId.StatsLastCooked}>
          <ul className="space-y-1">
            {cooked.slice(0, 10).map((entry) => (
              <li key={entry.recipe.id} className="flex justify-between gap-3 py-1 text-sm">
                <Link to={`/recipes/${entry.recipe.id}`} className="truncate">
                  {entry.recipe.name}
                </Link>
                <span className="shrink-0 text-ink-muted">
                  {entry.at === null ? '' : formatRelativeDate(entry.at, now)}
                </span>
              </li>
            ))}
          </ul>
        </StatCard>
      ) : null}

      {data && data.dietSplit.some((entry) => entry.count > 0) ? (
        <StatCard title={fr.stats.dietSplit}>
          <ul>
            {data.dietSplit.map((entry) => (
              <StatBar
                key={entry.diet}
                label={formatTag(entry.diet)}
                value={PERCENT.format(entry.share)}
                ratio={entry.share}
              />
            ))}
          </ul>
        </StatCard>
      ) : null}

      {(data?.monthlyDiversity.length ?? 0) > 0 ? (
        <StatCard title={fr.stats.diversity}>
          <ul>
            {data?.monthlyDiversity.map((entry, index) => (
              <StatBar
                key={entry.month}
                index={index}
                label={formatMonth(entry.month)}
                value={formatNumber(entry.distinctRecipes)}
                ratio={entry.distinctRecipes / topDiversity}
                muted={entry.distinctRecipes === 0}
              />
            ))}
          </ul>
        </StatCard>
      ) : null}

      {(data?.topPurchasedIngredients.length ?? 0) > 0 ? (
        <StatCard title={fr.stats.topIngredients}>
          <ul>
            {data?.topPurchasedIngredients.map((entry, index) => (
              <StatBar
                key={entry.ingredient.id}
                index={index}
                label={entry.ingredient.name}
                value={fr.stats.times(entry.count)}
                ratio={entry.count / topIngredient}
              />
            ))}
          </ul>
        </StatCard>
      ) : null}

      <div className="h-6" />
    </Screen>
  )
}
