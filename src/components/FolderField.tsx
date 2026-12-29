import { useState } from 'react'
import { FolderOpen } from 'lucide-react'
import { invoke, isTauri } from '@tauri-apps/api/core'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'

export function FolderField({ id, value, onChange, recent = [], label }: {
  id: string
  value: string
  onChange: (path: string) => void
  recent?: string[]
  label: string
}) {
  const [error, setError] = useState(false)
  const [picking, setPicking] = useState(false)
  async function browse() {
    setError(false)
    setPicking(true)
    try {
      const path = await invoke<string | null>('choose_directory')
      if (path) onChange(path)
    } catch {
      setError(true)
    } finally {
      setPicking(false)
    }
  }
  return (
    <div className="min-w-0 flex-1">
      <div className="flex items-center gap-2">
        <Input id={id} aria-label={label} className="h-10 min-w-0" value={value}
          onChange={e => onChange(e.target.value)} list={id + '-paths'} />
        <datalist id={id + '-paths'}>
          {Array.from(new Set(recent.filter(Boolean))).map(path => <option key={path} value={path} />)}
        </datalist>
        {isTauri() && <Button variant="outline" className="h-10" disabled={picking} onClick={browse}>
          <FolderOpen /> Browse
        </Button>}
      </div>
      {error && <p role="alert" className="mt-1 text-[12px] text-fg-error">Enter the folder path manually.</p>}
    </div>
  )
}
