import { useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import { Link } from 'react-router-dom'
import { metricsAPI } from '../services/api'
import { formatCurrency, formatHours } from '../utils/date'
import type { Metrics } from '../types'
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts'
import PullToRefresh from '../components/PullToRefresh'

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
      <div className="flex items-center justify-center h-64">
        <div className="text-ink-muted">Loading...</div>
      </div>
    )
  }

  if (!metrics) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-danger-ink">Failed to load metrics</div>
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
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 page-with-nav">
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="mb-6"
      >
        <Link to="/home" className="text-sm font-medium text-okami-accent">
          ← Home
        </Link>
        <h1 className="mt-1 text-2xl font-bold text-ink sm:text-3xl">
          Detailed metrics
        </h1>
      </motion.div>

      {/* Combined Metrics Section */}
      <motion.div
        initial={{ opacity: 0, scale: 0.9 }}
        animate={{ opacity: 1, scale: 1 }}
        className="bg-surface rounded-lg shadow p-6 mb-6"
      >
        <div className="grid grid-cols-2 md:grid-cols-4 gap-6">
          <div>
            <div className="text-sm font-medium text-ink-muted">Total Hours</div>
            <div className="text-2xl font-bold text-ink mt-1">
              {formatHours(metrics.currentPeriod.totalHours)}
            </div>
            {metrics.currentPeriod.overtimeHours > 0 && (
              <div className="text-xs text-accent mt-1">
                {formatHours(metrics.currentPeriod.overtimeHours)} overtime
              </div>
            )}
          </div>
          <div>
            <div className="text-sm font-medium text-ink-muted">Gross Pay</div>
            <div className="text-2xl font-bold text-ink mt-1">
              {formatCurrency(metrics.currentPeriod.grossPay)}
            </div>
            {metrics.currentPeriod.overtimePay > 0 && (
              <div className="text-xs text-accent mt-1">
                +{formatCurrency(metrics.currentPeriod.overtimePay)} OT
              </div>
            )}
          </div>
          <div>
            <div className="text-sm font-medium text-ink-muted">Net Pay</div>
            <div className="text-2xl font-bold text-accent mt-1">
              {formatCurrency(metrics.currentPeriod.netPay)}
            </div>
          </div>
          <div>
            <div className="text-sm font-medium text-ink-muted">Avg Hours/Day</div>
            <div className="text-2xl font-bold text-ink mt-1">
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
        className="bg-surface rounded-lg shadow p-6 mb-6"
      >
        <h2 className="text-xl font-semibold text-ink mb-4">
          Pay Breakdown
        </h2>
        <div className="space-y-4">
          <div className="flex justify-between">
            <span className="text-ink-muted">Regular Hours</span>
            <span className="font-semibold text-ink">
              {formatHours(metrics.currentPeriod.regularHours)}
            </span>
          </div>
          {metrics.currentPeriod.overtimeHours > 0 && (
            <div className="flex justify-between border-l-4 border-accent pl-3">
              <span className="text-accent font-medium">Overtime Hours (1.5x)</span>
              <span className="font-semibold text-accent">
                {formatHours(metrics.currentPeriod.overtimeHours)}
              </span>
            </div>
          )}
          <div className="flex justify-between">
            <span className="text-ink-muted">Regular Pay</span>
            <span className="font-semibold text-ink">
              {formatCurrency(metrics.currentPeriod.regularPay)}
            </span>
          </div>
          {metrics.currentPeriod.overtimePay > 0 && (
            <div className="flex justify-between border-l-4 border-accent pl-3">
              <span className="text-accent font-medium">Overtime Pay (1.5x rate)</span>
              <span className="font-semibold text-accent">
                {formatCurrency(metrics.currentPeriod.overtimePay)}
              </span>
            </div>
          )}
          <div className="flex justify-between border-t pt-2">
            <span className="text-ink-muted">Gross Pay</span>
            <span className="font-semibold text-ink">
              {formatCurrency(metrics.currentPeriod.grossPay)}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-ink-muted">Federal Tax</span>
            <span className="text-ink">
              {formatCurrency(metrics.currentPeriod.federalTax)}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-ink-muted">State Tax (MT)</span>
            <span className="text-ink">
              {formatCurrency(metrics.currentPeriod.stateTax)}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-ink-muted">FICA</span>
            <span className="text-ink">
              {formatCurrency(metrics.currentPeriod.fica)}
            </span>
          </div>
          <div className="flex justify-between border-t pt-2 font-bold">
            <span className="text-ink">Net Pay</span>
            <span className="text-accent">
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
        className="min-w-0 overflow-hidden rounded-lg bg-surface p-4 shadow sm:p-6"
      >
        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <h2 className="text-lg font-semibold text-ink sm:text-xl">
            {chartView === 'daily' ? 'Daily Hours' : chartView === 'weekly' ? 'Weekly Hours' : 'Monthly Hours'}
          </h2>
          <div className="grid grid-cols-3 gap-2 sm:flex">
            <button
              onClick={() => setChartView('daily')}
              className={`px-3 py-1 rounded-lg text-sm font-medium transition-colors ${
                chartView === 'daily'
                  ? 'bg-accent text-on-accent'
                  : 'bg-surface-3 text-ink hover:bg-line-strong'
              }`}
            >
              Daily
            </button>
            <button
              onClick={() => setChartView('weekly')}
              className={`px-3 py-1 rounded-lg text-sm font-medium transition-colors ${
                chartView === 'weekly'
                  ? 'bg-accent text-on-accent'
                  : 'bg-surface-3 text-ink hover:bg-line-strong'
              }`}
            >
              Weekly
            </button>
            <button
              onClick={() => setChartView('yearly')}
              className={`px-3 py-1 rounded-lg text-sm font-medium transition-colors ${
                chartView === 'yearly'
                  ? 'bg-accent text-on-accent'
                  : 'bg-surface-3 text-ink hover:bg-line-strong'
              }`}
            >
              Monthly
            </button>
          </div>
        </div>
        <div className="chart-themed min-w-0 w-full">
        <ResponsiveContainer width="100%" height={260}>
          <BarChart data={chartData} margin={{ left: 0, right: 8, top: 8, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" />
            <XAxis dataKey="date" tick={{ fontSize: 11 }} interval="preserveStartEnd" />
            <YAxis width={32} tick={{ fontSize: 11 }} />
            <Tooltip formatter={(v) => [typeof v === 'number' ? v.toFixed(2) : v, 'Hours']} />
            <Bar dataKey="hours" radius={[4, 4, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
        </div>
      </motion.div>


      </div>
    </PullToRefresh>
  )
}

