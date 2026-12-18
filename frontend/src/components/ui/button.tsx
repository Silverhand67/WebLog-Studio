import type { ComponentProps } from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { clsx } from "clsx";
import { twMerge } from "tailwind-merge";

// Local shadcn/ui Button, adapted for the desktop toolbar.
const variants = cva(
  "inline-flex items-center justify-center whitespace-nowrap gap-2 rounded-lg text-sm font-medium transition-colors disabled:opacity-50 disabled:pointer-events-none disabled:cursor-default [&_svg]:size-4",
  {
    variants: {
      variant: { default: "primary", outline: "outline-btn", ghost: "ghost" },
      size: { default: "h-9 px-4", sm: "h-8 px-3 text-xs", icon: "size-9" },
    },
    defaultVariants: { variant: "outline", size: "default" },
  },
);
export function Button({
  variant,
  size,
  className,
  asChild = false,
  ...props
}: ComponentProps<"button"> &
  VariantProps<typeof variants> & { asChild?: boolean }) {
  const Comp = asChild ? Slot : "button";
  return (
    <Comp
      className={twMerge(clsx(variants({ variant, size }), className))}
      {...props}
    />
  );
}
