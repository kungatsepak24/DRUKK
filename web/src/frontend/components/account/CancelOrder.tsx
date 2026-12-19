"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { cancelMyOrder } from "@/backend/actions/orders";
import { Button, Notice } from "@/frontend/components/ui/Form";

/** Shown on an order until we confirm it: they can change their mind without having to call. */
export default function CancelOrder({ number }: { number: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <div>
      <Button
        variant="line"
        className="text-ivory"
        busy={busy}
        onClick={async () => {
          if (!confirm(`Cancel order ${number}? The pieces go back to the collection.`)) return;
          setBusy(true);
          setError(null);
          const r = await cancelMyOrder(number);
          setBusy(false);
          if (!r.ok) return setError(r.error);
          router.refresh();
        }}
      >
        Cancel this order
      </Button>
      {error && (
        <div className="mt-4">
          <Notice>{error}</Notice>
        </div>
      )}
    </div>
  );
}
