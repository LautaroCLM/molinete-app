import { cn } from "cn"

function Skeleton({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="skeleton"
      className={cn("carga-brillo rounded-md", className)}
      {...props}
    />
  )
}

export { Skeleton }
