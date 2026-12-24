import type { ComponentProps } from 'react'
import { cn } from '@/lib/utils/cn'

export function Skeleton({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div
      aria-hidden="true"
      data-slot="skeleton"
      className={cn('animate-pulse rounded-md bg-surface-high', className)}
      {...props}
    />
  )
}
