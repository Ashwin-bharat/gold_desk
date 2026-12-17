import { Slot } from "@radix-ui/react-slot";
import { cva } from "class-variance-authority";
import { twMerge } from "tailwind-merge";
const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 rounded-lg font-medium transition-colors disabled:opacity-40",
  {
    variants: {
      variant: {
        default: "bg-[#171c26] text-white hover:bg-slate-700",
        outline: "border border-gray-200 bg-white hover:bg-gray-50",
      },
    },
  },
);
export function Button({
  asChild,
  variant = "default",
  className,
  ...props
}: React.ComponentProps<"button"> & {
  asChild?: boolean;
  variant?: "outline" | "default";
}) {
  const Comp = asChild ? Slot : "button";
  return (
    <Comp
      className={twMerge(buttonVariants({ variant }), className)}
      {...props}
    />
  );
}
