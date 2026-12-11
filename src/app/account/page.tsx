import { getProducts } from "@/lib/store";
import { AccountOverviewClient } from "@/features/account/overview-client";

export const dynamic = "force-dynamic";

export default async function AccountPage() {
  const products = await getProducts();
  const popularProducts = [...products]
    .sort((a, b) => Number(b.isBestseller) - Number(a.isBestseller) || b.popularity - a.popularity)
    .slice(0, 4);

  return <AccountOverviewClient popularProducts={popularProducts} />;
}
