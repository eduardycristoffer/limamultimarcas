import { cn } from "@/lib/utils";
import { money } from "@/lib/format";

const SIZES = { xs: "text-[15px]", sm: "text-[18px]", md: "text-[21px]", lg: "text-[28px]", xl: "text-[34px]" } as const;

/** Preço limpo, sem centavos sobrescritos: "R$ 6.189,99" (valores redondos: "R$ 3.990"). */
export function Price({ cents, size = "lg", className, strike = false }: { cents: number; size?: keyof typeof SIZES; className?: string; strike?: boolean }) {
  return (
    <span className={cn("font-display font-semibold leading-none tracking-[-0.02em]", SIZES[size], strike && "font-normal text-muted-foreground line-through", className)}>
      {money(cents)}
    </span>
  );
}

/** Texto corrido: "R$ 531,38"; valores redondos sem centavos ("R$ 300"). */
export const moneyCents = (cents: number) => money(cents);
