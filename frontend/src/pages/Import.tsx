import { useState, useEffect } from 'react'
import { motion } from 'framer-motion'
import { importAPI, timeEntriesAPI } from '../services/api'
import Dialog from '../components/Dialog'
import Button from '../components/Button'
import PullToRefresh from '../components/PullToRefresh'
import { useDialog } from '../hooks/useDialog'

export default function Import() {
  const [file, setFile] = useState<File | null>(null)
  const [csvContent, setCsvContent] = useState<string>('')
  const [loading, setLoading] = useState(false)
  const [result, setResult] = useState<{
    success: boolean
    imported: number
    skipped: number
    skippedInvalid?: number
    skippedBeforeStart?: number
    skippedAfterEnd?: number
    skippedLocked?: number
    total: number
    parsed?: number
  } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')
  const [clearStartDate, setClearStartDate] = useState('')
  const [clearEndDate, setClearEndDate] = useState('')
  const [clearing, setClearing] = useState(false)
  const [clearResult, setClearResult] = useState<{ deletedCount: number; skippedLocked?: number } | null>(null)
  const { dialog, showConfirm, closeDialog } = useDialog()

  // Default: no date filter so every row in the file is included
  useEffect(() => {
    setStartDate('')
    setEndDate('')
  }, [])

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFile = e.target.files?.[0]
    if (selectedFile) {
      setFile(selectedFile)
      setError(null)
      setResult(null)
      
      const reader = new FileReader()
      reader.onload = (event) => {
        const content = event.target?.result as string
        setCsvContent(content)
      }
      reader.readAsText(selectedFile)
    }
  }

  const handleImport = async () => {
    if (!csvContent) {
      setError('Please select a file first')
      return
    }

    setLoading(true)
    setError(null)
    setResult(null)

    try {
      const data = await importAPI.importHoursKeeper({
        csvContent,
        startDate: startDate || undefined,
        endDate: endDate || undefined
      })
      
      setResult(data)
    } catch (err: unknown) {
      const axiosError = err as { response?: { data?: { error?: string } } }
      setError((axiosError as { userMessage?: string }).userMessage || axiosError.response?.data?.error || 'Failed to import data')
    } finally {
      setLoading(false)
    }
  }

  const handleClearData = async () => {
    if (!clearStartDate || !clearEndDate) {
      setError('Please select both start and end dates for clearing data')
      return
    }

    const confirmed = await showConfirm(
      'Clear Imported Data',
      `Are you sure you want to delete ALL time entries between ${clearStartDate} and ${clearEndDate}? This action cannot be undone.`,
      'Delete',
      'Cancel'
    )

    if (!confirmed) return

    setClearing(true)
    setError(null)
    setClearResult(null)

    try {
      const data = await timeEntriesAPI.deleteBulk(clearStartDate, clearEndDate)
      setClearResult(data)
      // Clear the date fields after successful deletion
      setClearStartDate('')
      setClearEndDate('')
    } catch (err: unknown) {
      const axiosError = err as { response?: { data?: { error?: string } } }
      setError((axiosError as { userMessage?: string }).userMessage || axiosError.response?.data?.error || 'Failed to clear data')
    } finally {
      setClearing(false)
    }
  }

  const handleRefresh = async () => {
    // Clear any results/errors on refresh
    setResult(null)
    setError(null)
    setClearResult(null)
  }

  return (
    <PullToRefresh onRefresh={handleRefresh}>
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8 page-with-nav">
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
      >
        <h1 className="text-3xl font-bold text-ink mb-8">
          Import from Hours Keeper
        </h1>

        <div className="bg-surface rounded-lg shadow-lg p-6 mb-6">
          <h2 className="text-xl font-semibold text-ink mb-4">
            Upload Export File
          </h2>
          
          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-ink mb-2">
                Select CSV File from Hours Keeper
              </label>
              <input
                type="file"
                accept=".csv,.txt"
                onChange={handleFileSelect}
                className="block w-full text-sm text-ink-muted
                  file:mr-4 file:py-2 file:px-4
                  file:rounded-lg file:border-0
                  file:text-sm file:font-semibold
                  file:bg-accent-soft file:text-accent-ink
                  hover:file:brightness-95"
              />
              {file && (
                <p className="mt-2 text-sm text-ink-muted">
                  Selected: {file.name}
                </p>
              )}
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-sm font-medium text-ink mb-2">
                  Start Date (optional)
                </label>
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="field"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-ink mb-2">
                  End Date (optional)
                </label>
                <input
                  type="date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className="field"
                />
              </div>
            </div>

            <div className="bg-accent-soft border border-accent/30 rounded-lg p-4">
              <div className="text-sm text-accent-ink">
                <p className="mb-2">
                  <strong>Note:</strong> The import will:
                </p>
                <ul className="list-disc list-inside space-y-1">
                  <li>Parse your Hours Keeper export file</li>
                  <li>Create time entries for each record</li>
                  <li>Skip entries that already exist (based on date)</li>
                  <li>Apply your time rounding settings</li>
                  <li>Optional: set Start/End Date to limit the range; leave both empty to import every row in the file</li>
                </ul>
              </div>
            </div>

            {error && (
              <div className="bg-danger-soft border border-danger/30 rounded-lg p-4">
                <p className="text-sm text-danger-ink">{error}</p>
              </div>
            )}

            {result && (
              <div className="bg-success-soft border border-success/30 rounded-lg p-4">
                <p className="text-sm text-success-ink font-semibold mb-2">
                  Import Complete!
                </p>
                <ul className="text-sm text-success-ink space-y-1">
                  {result.parsed != null && <li>Rows in file: {result.parsed}</li>}
                  <li>✓ Imported: {result.imported} entries</li>
                  <li>⊘ Skipped (duplicates): {result.skipped} entries</li>
                  {result.skippedInvalid != null && result.skippedInvalid > 0 && (
                    <li>⊘ Skipped (invalid): {result.skippedInvalid} row(s)</li>
                  )}
                  {result.skippedBeforeStart != null && result.skippedBeforeStart > 0 && (
                    <li>⊘ Before start date: {result.skippedBeforeStart}</li>
                  )}
                  {result.skippedAfterEnd != null && result.skippedAfterEnd > 0 && (
                    <li>⊘ After end date: {result.skippedAfterEnd}</li>
                  )}
                  {result.skippedLocked != null && result.skippedLocked > 0 && (
                    <li>⊘ In a submitted, approved or locked pay period: {result.skippedLocked}</li>
                  )}
                  <li>Total in range: {result.total} entries</li>
                </ul>
              </div>
            )}

            <Button
              type="button"
              variant="primary"
              size="lg"
              fullWidth
              loading={loading}
              disabled={!file}
              onClick={handleImport}
              className="shadow-lg"
            >
              {loading ? 'Importing...' : 'Import Data'}
            </Button>
          </div>
        </div>

        {/* Clear Imported Data Section */}
        <div className="bg-surface rounded-lg shadow-lg p-6 mb-6">
          <h2 className="text-xl font-semibold text-ink mb-4">
            Clear Imported Data
          </h2>
          <div className="space-y-4">
            <div className="bg-warning-soft border border-warning/30 rounded-lg p-4">
              <p className="text-sm text-warning-ink">
                <strong>Warning:</strong> This will permanently delete all time entries within the selected date range. This action cannot be undone.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-sm font-medium text-ink mb-2">
                  Start Date
                </label>
                <input
                  type="date"
                  value={clearStartDate}
                  onChange={(e) => setClearStartDate(e.target.value)}
                  className="field focus:border-danger focus:ring-danger/15"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-ink mb-2">
                  End Date
                </label>
                <input
                  type="date"
                  value={clearEndDate}
                  onChange={(e) => setClearEndDate(e.target.value)}
                  className="field focus:border-danger focus:ring-danger/15"
                />
              </div>
            </div>

            {clearResult && (
              <div className="bg-success-soft border border-success/30 rounded-lg p-4">
                <p className="text-sm text-success-ink font-semibold">
                  Successfully deleted {clearResult.deletedCount} time entries
                </p>
                {clearResult.skippedLocked != null && clearResult.skippedLocked > 0 && (
                  <p className="text-sm text-success-ink mt-1">
                    Kept {clearResult.skippedLocked} in submitted, approved or locked pay periods.
                  </p>
                )}
              </div>
            )}

            <Button
              type="button"
              variant="danger"
              size="lg"
              fullWidth
              loading={clearing}
              disabled={!clearStartDate || !clearEndDate}
              onClick={handleClearData}
              className="shadow-lg"
            >
              {clearing ? 'Deleting...' : 'Clear Data'}
            </Button>
          </div>
        </div>

        <div className="bg-surface rounded-lg shadow-lg p-6">
          <h2 className="text-xl font-semibold text-ink mb-4">
            Supported Formats
          </h2>
          <div className="space-y-2 text-sm text-ink-muted">
            <p>The import supports CSV files from Hours Keeper with columns such as:</p>
            <ul className="list-disc list-inside space-y-1 ml-4">
              <li>Date, Start Time, End Time, Duration, Notes</li>
              <li>Date, Clock In, Clock Out, Hours, Minutes</li>
              <li>Date, Duration (as "8:30"), Notes</li>
              <li>Any combination of date, time, and duration fields</li>
            </ul>
            <p className="mt-4">
              The importer will automatically detect and parse the available fields.
            </p>
          </div>
        </div>
      </motion.div>

      {/* Dialog */}
      <Dialog
        open={dialog.open}
        onClose={closeDialog}
        title={dialog.title}
        message={dialog.message}
        type={dialog.type}
        confirmText={dialog.confirmText}
        cancelText={dialog.cancelText}
        onConfirm={dialog.onConfirm}
        onCancel={dialog.onCancel}
      />
      </div>
    </PullToRefresh>
  )
}

