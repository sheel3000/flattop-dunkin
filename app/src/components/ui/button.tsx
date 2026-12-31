import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-full text-[15px] font-medium tracking-[-0.01em] outline-none transition-[background,box-shadow,transform,scale,color,filter] duration-150 ease-out active:scale-[0.98] motion-reduce:transition-none motion-reduce:active:scale-100 disabled:pointer-events-none disabled:opacity-45 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring aria-invalid:outline-destructive [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        default: "text-primary-foreground bg-foreground !text-card hover:opacity-85",
        brand: "text-brand-foreground bg-brand hover:opacity-85",
        destructive: "bg-destructive text-white hover:brightness-105 focus-visible:outline-destructive",
        outline: "border border-input bg-card text-foreground hover:bg-accent aria-invalid:border-destructive",
        secondary: "bg-secondary text-secondary-foreground hover:bg-fu-selected",
        ghost: "text-fu-body hover:bg-accent hover:text-accent-foreground",
        link: "text-foreground underline-offset-4 hover:underline",
      },
      size: {
        xs: "h-6 gap-1 px-2 text-[13px] [&_svg:not([class*='size-'])]:size-3",
        default: "h-11 px-5",
        sm: "h-9 px-3.5 text-[15px]",
        lg: "h-11 px-5 text-[15px]",
        "icon-xs": "size-6 [&_svg:not([class*='size-'])]:size-3",
        icon: "size-9",
        "icon-sm": "size-8",
        "icon-lg": "size-11",
      },
    },
    defaultVariants: { variant: "default", size: "default" },
  },
);

function Button({
  className,
  variant,
  size,
  asChild = false,
  ...props
}: React.ComponentProps<"button"> & VariantProps<typeof buttonVariants> & { asChild?: boolean }) {
  const Comp = asChild ? Slot : "button";
  return (
    <Comp
      data-slot="button"
      data-variant={variant ?? "default"}
      data-size={size ?? "default"}
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  );
}

export { Button, buttonVariants };
