import { Suspense } from "react";
import OrdersPage from "@/frontend/components/admin/OrdersPage";

export const metadata = { title: "Orders" };

export default function Page() {
  return (
    <Suspense>
      <OrdersPage />
    </Suspense>
  );
}
