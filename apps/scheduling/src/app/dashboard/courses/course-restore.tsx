'use client'

import { useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { restoreCourse } from './actions'
import { Button } from '@/components/ui/button'

// Restore button for an archived course template (paired with CourseForm's 归档 action).
export default function CourseRestore({ courseId }: { courseId: string }) {
  const [pending, startTransition] = useTransition()
  const router = useRouter()

  return (
    <Button
      variant="secondary"
      disabled={pending}
      onClick={() =>
        startTransition(async () => {
          await restoreCourse(courseId)
          router.refresh()
        })
      }
    >
      {pending ? '恢复中…' : '恢复'}
    </Button>
  )
}
