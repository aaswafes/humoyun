// Salah, Tahajjud and Qazo built their own B card before the kit had one.
// They now use the kit's (src/components/ui/card.tsx), so every page's cards
// share one header, footer and grid. This name stays only so an import made
// against the old path keeps working; new code imports the kit directly.
export { Card, CardFooter, CardHeader, FULL, GRID, MAIN, SIDE } from "@/components/ui/card";
