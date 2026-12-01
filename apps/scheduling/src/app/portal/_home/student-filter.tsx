import Link from 'next/link'
import { cn } from '@/lib/cn'
import type { PortalCard } from '../data'

// 纯 <Link href="?child=...">,零客户端 JS——多孩家长用它筛选下面几个面板。单孩家庭不渲染
// (没有筛选的意义)。
export function StudentFilter({
  cards,
  selectedChild,
}: {
  cards: PortalCard[]
  selectedChild: string | null
}) {
  if (cards.length <= 1) return null

  return (
    <div className="mb-5 flex flex-wrap gap-2">
      <Link
        href="/portal"
        aria-current={!selectedChild ? 'page' : undefined}
        className={cn(
          'rounded-sm border px-3 py-1.5 text-xs font-medium transition',
          !selectedChild
            ? 'border-brand bg-brand-50 text-brand'
            : 'border-line text-ink-muted hover:bg-brand-50',
        )}
      >
        全部
      </Link>
      {cards.map((card) => (
        <Link
          key={card.studentId}
          href={`/portal?child=${card.studentId}`}
          aria-current={selectedChild === card.studentId ? 'page' : undefined}
          className={cn(
            'rounded-sm border px-3 py-1.5 text-xs font-medium transition',
            selectedChild === card.studentId
              ? 'border-brand bg-brand-50 text-brand'
              : 'border-line text-ink-muted hover:bg-brand-50',
          )}
        >
          {card.studentName}
        </Link>
      ))}
    </div>
  )
}
