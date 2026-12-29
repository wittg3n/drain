import { cn } from '@/lib/utils'

/*
  FileTypeIcon — the file identity mark.

  A custom outlined document with a folded corner, drawn in a single
  luminance, carrying a category symbol inside rather than a colour:
  a play triangle for video, a waveform for audio, a stacked archive for
  compressed files, ruled lines for documents, a mountain for images.
  Never a colourful file-type illustration.

  Two sizes: the compact 16px mark used in list rows, and the large mark
  used by the download dialog's file identity section.
*/

export type FileCategory = 'video' | 'audio' | 'archive' | 'document' | 'image' | 'file'

const EXT_CATEGORY: Record<string, FileCategory> = {
  // video
  ogv: 'video', mp4: 'video', mkv: 'video', mov: 'video', avi: 'video', webm: 'video', m4v: 'video',
  // audio
  mp3: 'audio', wav: 'audio', flac: 'audio', m4a: 'audio', aac: 'audio', ogg: 'audio',
  // archives
  zip: 'archive', rar: 'archive', '7z': 'archive', tar: 'archive', gz: 'archive',
  bz2: 'archive', xz: 'archive', dmg: 'archive', iso: 'archive', pkg: 'archive',
  // documents
  pdf: 'document', doc: 'document', docx: 'document', txt: 'document', md: 'document',
  csv: 'document', epub: 'document', json: 'document',
  // images
  png: 'image', jpg: 'image', jpeg: 'image', gif: 'image', webp: 'image', svg: 'image',
  tiff: 'image', heic: 'image',
}

/** The extension shown inside the compact mark, in short uppercase text. */
const SHORT_LABEL: Record<string, string> = {
  zip: 'ZIP', mp4: 'MP4', mkv: 'MKV', mov: 'MOV', pdf: 'PDF', '7z': '7Z', rar: 'RAR',
  dmg: 'DMG', pkg: 'PKG', exe: 'EXE', iso: 'ISO', tar: 'TAR', gz: 'GZ', png: 'PNG',
  jpg: 'JPG', jpeg: 'JPG', svg: 'SVG', mp3: 'MP3', wav: 'WAV', flac: 'FLAC',
  json: 'JSON', txt: 'TXT', csv: 'CSV', epub: 'EPUB',
}

export function categoryOf(name: string): FileCategory {
  const i = name.lastIndexOf('.')
  if (i <= 0) return 'file'
  return EXT_CATEGORY[name.slice(i + 1).toLowerCase()] ?? 'file'
}

function extensionOf(name: string): string {
  const i = name.lastIndexOf('.')
  if (i <= 0) return ''
  return name.slice(i + 1).toUpperCase()
}

/*
  The category symbols, drawn on a 24-unit grid so they sit correctly
  inside both the 16px and the 40px document outline.
*/
function CategorySymbol({ category }: { category: FileCategory }) {
  const stroke = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.7 } as const
  switch (category) {
    case 'video':
      return <path d="M10 8.6 16.2 12 10 15.4z" {...stroke} strokeLinejoin="round" />
    case 'audio':
      return (
        <g {...stroke} strokeLinecap="round">
          <path d="M8 12h1.6M11.2 9v6M14 10.6v2.8M16.8 8.4v7.2" />
        </g>
      )
    case 'archive':
      return (
        <g {...stroke} strokeLinecap="round">
          <rect x="8.4" y="9" width="7.2" height="6" rx="1" />
          <path d="M8.4 11.4h7.2" />
        </g>
      )
    case 'document':
      return (
        <g {...stroke} strokeLinecap="round">
          <path d="M9 10h6M9 12h6M9 14h3.6" />
        </g>
      )
    case 'image':
      return (
        <g {...stroke} strokeLinejoin="round">
          <path d="M8.6 14.6 11 12l1.6 1.6 2.4-2.6 2.6 3.6z" />
          <circle cx="10.4" cy="10.4" r="0.9" />
        </g>
      )
    default:
      return (
        <g {...stroke} strokeLinecap="round">
          <path d="M9 10h6M9 12h6M9 14h3.6" />
        </g>
      )
  }
}

export function FileTypeIcon({
  name,
  size = 16,
  className,
}: {
  name: string
  /** Rendered pixel size of the square mark. */
  size?: number
  className?: string
}) {
  const category = categoryOf(name)
  const large = size >= 28

  return (
    <svg
      viewBox="0 0 16 16"
      width={size}
      height={size}
      className={cn('shrink-0', className)}
      aria-hidden
    >
      {/* the document outline with a folded corner */}
      <path
        d="M3.25 1.75h6.1L13.25 5.6v8.65h-10z"
        fill="none"
        stroke="currentColor"
        strokeWidth={large ? 0.85 : 1.3}
        opacity="0.6"
      />
      <path
        d="M9.35 1.75v3.85h3.9"
        fill="none"
        stroke="currentColor"
        strokeWidth={large ? 0.85 : 1.3}
        opacity="0.4"
      />

      {large ? (
        /* the category symbol is drawn on a 24-unit grid, mapped into the
           lower body of the 16-unit document */
        <g transform="translate(2.6 6.4) scale(0.45)">
          <CategorySymbol category={category} />
        </g>
      ) : (
        <text
          x="7.75"
          y="11.9"
          textAnchor="middle"
          fontSize={5.4}
          fontFamily="'Geist Mono', ui-monospace, monospace"
          letterSpacing="0.02em"
          fill="currentColor"
          opacity="0.92"
          style={{ fontVariantNumeric: 'tabular-nums' }}
        >
          {SHORT_LABEL[extensionOf(name).toLowerCase()] ?? extensionOf(name).slice(0, 4)}
        </text>
      )}
    </svg>
  )
}
