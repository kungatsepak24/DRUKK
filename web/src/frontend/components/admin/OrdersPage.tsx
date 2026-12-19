"use client";

import { useSearchParams } from "next/navigation";
import { OrdersAdmin } from "@/frontend/components/admin/Admin";

export default function OrdersPage() {
  return <OrdersAdmin initialStatus={useSearchParams().get("status") ?? undefined} />;
}
