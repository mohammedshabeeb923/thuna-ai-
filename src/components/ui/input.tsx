import React from 'react';
import { cn } from '@/lib/utils';

export const Input = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(
  ({ className, ...props }, ref) => (
    <input
      ref={ref}
      className={cn(
        'flex h-10 w-full rounded-xl border border-zinc-300 bg-white px-3.5 py-2 text-sm text-[#0A0A0A] placeholder:text-zinc-400 focus:border-black focus:outline-none focus:ring-2 focus:ring-black/10 disabled:opacity-50',
        className
      )}
      {...props}
    />
  )
);
Input.displayName = 'Input';

export const Textarea = React.forwardRef<
  HTMLTextAreaElement,
  React.TextareaHTMLAttributes<HTMLTextAreaElement>
>(({ className, ...props }, ref) => (
  <textarea
    ref={ref}
    className={cn(
      'flex min-h-[100px] w-full rounded-xl border border-zinc-300 bg-white px-3.5 py-2.5 text-sm text-[#0A0A0A] placeholder:text-zinc-400 focus:border-black focus:outline-none focus:ring-2 focus:ring-black/10 disabled:opacity-50',
      className
    )}
    {...props}
  />
));
Textarea.displayName = 'Textarea';
