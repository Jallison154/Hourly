import { useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import { Link } from 'react-router-dom'
import { metricsAPI } from '../services/api'
import { formatCurrency, formatHours } from '../utils/date'
import type { Metrics } from '../types'
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts'
import PullToRefresh from '../components/PullToRefresh'
import { PageSkeleton, Segmented } from '../components/ui'

export default function Dashboard() {
  const [metrics, setMetrics] = useState<Metrics | null>(null)
  const [loading, setLoading] = useState(true)
  const [chartView, setChartView] = useState<'daily' | 'weekly' | 'yearly'>('daily')

  useEffect(() => {
    loadMetrics()
  }, [])

  const loadMetrics = async () => {
    try {
      setLoading(true)
      const data = await metricsAPI.getMetrics()
      setMetrics(data)
    } catch (error) {
      console.error('Failed to load metrics:', error)
    } finally {
      setLoading(false)
    }
  }

  if (loading) {
    return (
      <PageSkeleton />
    )
  }

  if (!metrics) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-okami-danger">Failed to load metrics</div>
      </div>
    )
  }

  // Prepare chart data based on selected view
  const getChartData = () => {
    if (chartView === 'daily') {
      return Object.entries(metrics.dailyHours)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([date, hours]) => ({
          date: new Date(date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
          hours
        }))
    } else if (chartView === 'weekly') {
      return Object.entries(metrics.weeklyHours)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([week, hours]) => {
          // Parse week format: YYYY-Www
          const [year, weekNum] = week.split('-W')
          const weekStart = new Date(parseInt(year), 0, 1)
          const daysToAdd = (parseInt(weekNum) - 1) * 7
          weekStart.setDate(weekStart.getDate() + daysToAdd - weekStart.getDay())
          const weekEnd = new Date(weekStart)
          weekEnd.setDate(weekEnd.getDate() + 6)
          return {
            date: `${weekStart.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })} - ${weekEnd.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`,
            hours
          }
        })
    } else {
      return Object.entries(metrics.yearlyHours)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([month, hours]) => ({
          date: new Date(month + '-01').toLocaleDateString('en-US', { month: 'short', year: 'numeric' }),
          hours
        }))
    }
  }

  const chartData = getChartData()

  return (
    <PullToRefresh onRefresh={loadMetrics}>
      <div className="mx-auto w-full max-w-5xl px-4 pt-5 page-with-nav sm:px-6 sm:pt-8">
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="mb-6"
      >
        <Link to="/home" className="text-sm font-medium text-okami-accent">
          ← Home
        </Link>
        <h1 className="mt-1 font-display text-2xl font-bold text-okami-text sm:text-3xl">
          Detailed metrics
        </h1>
      </motion.div>

      {/* Combined Metrics Section */}
      <motion.div
        initial={{ opacity: 0, scale: 0.9 }}
        animate={{ opacity: 1, scale: 1 }}
        className="rounded-panel border border-okami-border bg-okami-panel shadow-panel p-4 sm:p-5 mb-6"
      >
        <div className="grid grid-cols-2 md:grid-cols-4 gap-6">
          <div>
            <div className="text-sm font-medium text-okami-muted">Total Hours</div>
            <div className="text-2xl font-bold text-okami-text mt-1">
              {formatHours(metrics.currentPeriod.totalHours)}
            </div>
            {metrics.currentPeriod.overtimeHours > 0 && (
              <div className="text-xs text-okami-warning mt-1">
                {formatHours(metrics.currentPeriod.overtimeHours)} overtime
              </div>
            )}
          </div>
          <div>
            <div className="text-sm font-medium text-okami-muted">Gross Pay</div>
            <div className="text-2xl font-bold text-okami-text mt-1">
              {formatCurrency(metrics.currentPeriod.grossPay)}
            </div>
            {metrics.currentPeriod.overtimePay > 0 && (
              <div className="text-xs text-okami-warning mt-1">
                +{formatCurrency(metrics.currentPeriod.overtimePay)} OT
              </div>
            )}
          </div>
          <div>
            <div className="text-sm font-medium text-okami-muted">Net Pay</div>
            <div className="text-2xl font-bold text-okami-accent mt-1">
              {formatCurrency(metrics.currentPeriod.netPay)}
            </div>
          </div>
          <div>
            <div className="text-sm font-medium text-okami-muted">Avg Hours/Day</div>
            <div className="text-2xl font-bold text-okami-text mt-1">
              {formatHours(metrics.currentPeriod.avgHoursPerDay)}
            </div>
          </div>
        </div>
      </motion.div>

      {/* Pay Breakdown Section */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.2 }}
        className="rounded-panel border border-okami-border bg-okami-panel shadow-panel p-4 sm:p-5 mb-6"
      >
        <h2 className="text-xl font-semibold text-okami-text mb-4">
          Pay Breakdown
        </h2>
        <div className="space-y-4">
          <div className="flex justify-between">
            <span className="text-okami-muted">Regular Hours</span>
            <span className="font-semibold text-okami-text">
              {formatHours(metrics.currentPeriod.regularHours)}
            </span>
          </div>
          {metrics.currentPeriod.overtimeHours > 0 && (
            <div className="flex justify-between border-l-4 border-okami-warning pl-3">
              <span className="text-okami-warning font-medium">Overtime Hours (1.5x)</span>
              <span className="font-semibold text-okami-warning">
                {formatHours(metrics.currentPeriod.overtimeHours)}
              </span>
            </div>
          )}
          <div className="flex justify-between">
            <span className="text-okami-muted">Regular Pay</span>
            <span className="font-semibold text-okami-text">
              {formatCurrency(metrics.currentPeriod.regularPay)}
            </span>
          </div>
          {metrics.currentPeriod.overtimePay > 0 && (
            <div className="flex justify-between border-l-4 border-okami-warning pl-3">
              <span className="text-okami-warning font-medium">Overtime Pay (1.5x rate)</span>
              <span className="font-semibold text-okami-warning">
                {formatCurrency(metrics.currentPeriod.overtimePay)}
              </span>
            </div>
          )}
          <div className="flex justify-between border-t pt-2">
            <span className="text-okami-muted">Gross Pay</span>
            <span className="font-semibold text-okami-text">
              {formatCurrency(metrics.currentPeriod.grossPay)}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-okami-muted">Federal Tax</span>
            <span className="text-okami-text">
              {formatCurrency(metrics.currentPeriod.federalTax)}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-okami-muted">State Tax (MT)</span>
            <span className="text-okami-text">
              {formatCurrency(metrics.currentPeriod.stateTax)}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-okami-muted">FICA</span>
            <span className="text-okami-text">
              {formatCurrency(metrics.currentPeriod.fica)}
            </span>
          </div>
          <div className="flex justify-between border-t pt-2 font-bold">
            <span className="text-okami-text">Net Pay</span>
            <span className="text-okami-accent">
              {formatCurrency(metrics.currentPeriod.netPay)}
            </span>
          </div>
        </div>
      </motion.div>

      {/* Hours Graph Section */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.3 }}
        className="min-w-0 overflow-hidden rounded-panel border border-okami-border bg-okami-panel p-4 shadow-panel sm:p-5"
      >
        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <h2 className="text-lg font-semibold text-okami-text sm:text-xl">
            {chartView === 'daily' ? 'Daily Hours' : chartView === 'weekly' ? 'Weekly Hours' : 'Monthly Hours'}
          </h2>
          <div className="sm:w-72">
            <Segmented
              ariaLabel="Chart range"
              value={chartView}
              onChange={setChartView}
              options={[
                { value: 'daily', label: 'Daily' },
                { value: 'weekly', label: 'Weekly' },
                { value: 'yearly', label: 'Monthly' },
              ]}
            />
          </div>
        </div>
        <div className="min-w-0 w-full">
        <ResponsiveContainer width="100%" height={260}>
          <BarChart data={chartData} margin={{ left: 0, right: 8, top: 8, bottom: 0 }}>
            <CartesianGrid vertical={false} stroke="rgb(var(--okami-border))" />
            <XAxis
              dataKey="date"
              tick={{ fontSize: 11, fill: 'rgb(var(--okami-muted))' }}
              tickLine={false}
              axisLine={{ stroke: 'rgb(var(--okami-border))' }}
              interval="preserveStartEnd"
            />
            <YAxis width={32} tick={{ fontSize: 11, fill: 'rgb(var(--okami-muted))' }} tickLine={false} axisLine={false} />
            <Tooltip
              cursor={{ fill: 'rgb(var(--okami-subtle))' }}
              contentStyle={{
                background: 'rgb(var(--okami-panel))',
                border: '1px solid rgb(var(--okami-border))',
                borderRadius: 12,
                color: 'rgb(var(--okami-text))',
                fontSize: 12,
              }}
              labelStyle={{ color: 'rgb(var(--okami-muted))' }}
              formatter={(value: number) => [formatHours(value), 'Hours']}
            />
            <Bar dataKey="hours" fill="rgb(var(--okami-accent))" radius={[4, 4, 0, 0]} maxBarSize={28} />
          </BarChart>
        </ResponsiveContainer>
        </div>
      </motion.div>


      </div>
    </PullToRefresh>
  )
}

