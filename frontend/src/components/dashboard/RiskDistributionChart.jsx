import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts'
import Panel from '../ui/Panel'
import ChartTooltip from './ChartTooltip'

export default function RiskDistributionChart({
  distribution,
  averageRisk,
  className,
  title = 'Risk Distribution',
  description = 'Open assessments grouped by severity.',
  action,
}) {
  const total = distribution.reduce((sum, item) => sum + item.value, 0)

  return (
    <Panel
      className={className}
      title={title}
      description={description}
      action={action}
    >
      <div className="grid items-center gap-4 sm:grid-cols-[minmax(0,1fr)_9.5rem]">
        <div className="relative h-56 min-w-0">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={distribution}
                dataKey="value"
                nameKey="name"
                innerRadius={62}
                outerRadius={84}
                paddingAngle={2}
                stroke="none"
                isAnimationActive={false}
              >
                {distribution.map((entry) => (
                  <Cell key={entry.name} fill={entry.color} />
                ))}
              </Pie>
              <Tooltip content={<ChartTooltip />} wrapperStyle={{ outline: 'none' }} />
            </PieChart>
          </ResponsiveContainer>
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
            <span className="font-mono text-3xl text-ink">{averageRisk}</span>
            <span className="text-[11px] uppercase tracking-[0.14em] text-faint">Avg risk</span>
          </div>
        </div>
        <ul className="space-y-3">
          {distribution.map((item) => {
            const percent = total > 0 ? Math.round((item.value / total) * 100) : 0
            return (
              <li key={item.name} className="flex items-center justify-between gap-3 text-sm">
                <span className="flex items-center gap-2 text-muted">
                  <span className="size-2 rounded-full" style={{ background: item.color }} />
                  {item.name}
                </span>
                <span className="font-mono text-xs text-ink">
                  {item.value}
                  <span className="ml-1 text-faint">{percent}%</span>
                </span>
              </li>
            )
          })}
        </ul>
      </div>
    </Panel>
  )
}
