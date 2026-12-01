import { cn } from '@/lib/cn'

type AvatarSize = 'sm' | 'md' | 'lg'

const sizeClassName: Record<AvatarSize, string> = {
  sm: 'h-6 w-6 text-xs',
  md: 'h-9 w-9 text-sm',
  lg: 'h-14 w-14 text-base',
}

function initialsFrom(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return '?'
  if (parts.length === 1) return parts[0]!.slice(0, 1).toUpperCase()
  return (parts[0]![0] + parts[parts.length - 1]![0]).toUpperCase()
}

export function Avatar({
  name,
  src,
  size = 'md',
  className,
}: {
  name: string
  src?: string | null
  size?: AvatarSize
  className?: string
}) {
  if (src) {
    // 头像来源是任意 OAuth URL,next.config 没配 images.remotePatterns(与 src/lib/schedule-card.tsx 同样的取舍)。
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={src}
        alt={name}
        className={cn('rounded-full object-cover', sizeClassName[size], className)}
      />
    )
  }
  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center justify-center rounded-full bg-brand-100 font-display font-semibold text-brand',
        sizeClassName[size],
        className,
      )}
      aria-hidden="true"
    >
      {initialsFrom(name)}
    </span>
  )
}
