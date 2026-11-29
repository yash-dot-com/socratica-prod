import { Button as ButtonPrimitive } from "@base-ui/react/button"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "cn"

const buttonVariants = cva(
  "group/button inline-flex shrink-0 items-center justify-center rounded-full border border-transparent bg-clip-padding text-[length:var(--chat-font-detail)]/5 font-semibold whitespace-nowrap cursor-pointer transition-[background-color,border-color,color,transform] motion-reduce:transition-none select-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring enabled:active:scale-[.97] motion-reduce:active:scale-100 disabled:pointer-events-none disabled:opacity-40 aria-disabled:opacity-40 aria-invalid:border-destructive aria-invalid:ring-2 aria-invalid:ring-destructive/20 dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        default: "bg-primary text-primary-foreground hover:bg-primary/85",
        outline:
          "border-[color:var(--control-border)] text-foreground hover:bg-accent aria-expanded:bg-accent aria-pressed:bg-accent",
        secondary:
          "bg-secondary text-secondary-foreground border-foreground/20 hover:bg-accent aria-expanded:bg-accent aria-pressed:border-ring",
        ghost:
          "text-muted-foreground hover:bg-accent hover:text-foreground aria-expanded:bg-accent aria-expanded:text-foreground aria-pressed:bg-accent aria-pressed:text-foreground",
        destructive:
          "bg-destructive text-[color:var(--danger-on-fill)] hover:bg-[var(--danger-hover)]",
        "destructive-outline": "border-destructive/65 bg-destructive/5 text-destructive hover:bg-destructive/15 aria-expanded:bg-destructive/15",
        link: "text-foreground underline underline-offset-4 hover:text-primary",
      },
      size: {
        default:
          "h-control gap-2 px-2 has-[svg]:px-3 [&_svg:not([class*='size-'])]:size-3.5",
        xs: "h-6 gap-2 px-2 has-[svg]:px-3 [&_svg:not([class*='size-'])]:size-2.5",
        sm: "h-control gap-2 px-2 has-[svg]:px-3 [&_svg:not([class*='size-'])]:size-3",
        lg: "h-control gap-2 px-2 has-[svg]:px-3 [&_svg:not([class*='size-'])]:size-4",
        icon: "size-control [&_svg:not([class*='size-'])]:size-3.5",
        "icon-xs": "size-5 [&_svg:not([class*='size-'])]:size-2.5",
        "icon-sm": "size-6 [&_svg:not([class*='size-'])]:size-3",
        "icon-lg": "size-control [&_svg:not([class*='size-'])]:size-4",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

function Button({
  className,
  variant = "default",
  size = "default",
  ...props
}: ButtonPrimitive.Props & VariantProps<typeof buttonVariants>) {
  return (
    <ButtonPrimitive
      data-slot="button"
      data-button-variant={variant}
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  )
}

export { Button, buttonVariants }
