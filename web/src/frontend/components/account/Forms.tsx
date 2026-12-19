"use client";

import { useState } from "react";
import { INDIAN_STATES } from "@/shared/india";
import { saveAddress } from "@/backend/actions/account";
import { Button, Field, Notice, Select } from "@/frontend/components/ui/Form";

export type AddressRow = { id: string; label: string; fullName: string; phone: string; line1: string; line2: string | null; landmark: string | null; city: string; state: string; pincode: string; isDefault: boolean };

type Tone = "dark" | "light";

/** A delivery address. Field names and autocomplete hints let the browser fill it in one tap. */
export function AddressForm({ initial, onSaved, onCancel, tone = "dark", defaultName, defaultPhone }: { initial?: AddressRow | null; onSaved: (row: AddressRow) => void; onCancel?: () => void; tone?: Tone; defaultName?: string; defaultPhone?: string | null }) {
  const [f, setF] = useState({
    label: initial?.label ?? "Home",
    fullName: initial?.fullName ?? defaultName ?? "",
    phone: (initial?.phone ?? defaultPhone ?? "").replace(/^\+91/, ""),
    line1: initial?.line1 ?? "",
    line2: initial?.line2 ?? "",
    landmark: initial?.landmark ?? "",
    city: initial?.city ?? "",
    state: initial?.state ?? "",
    pincode: initial?.pincode ?? "",
    isDefault: initial?.isDefault ?? false,
  });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<{ msg: string; field?: string } | null>(null);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF((s) => ({ ...s, [k]: e.target.type === "checkbox" ? (e.target as HTMLInputElement).checked : e.target.value }));
  const fe = (k: string) => (err?.field === k ? err.msg : null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    const r = await saveAddress(initial?.id ?? null, f);
    setBusy(false);
    if (!r.ok) return setErr({ msg: r.error, field: r.field });
    onSaved(r.data as AddressRow);
  };

  return (
    <form onSubmit={submit} className="grid gap-x-8 gap-y-7 sm:grid-cols-2" autoComplete="on">
      <div className="flex flex-wrap gap-2 sm:col-span-2" role="group" aria-label="Label">
        {["Home", "Work", "Family"].map((l) => (
          <button key={l} type="button" onClick={() => setF((s) => ({ ...s, label: l }))} aria-pressed={f.label === l} className={`border px-4 py-1.5 text-[0.62rem] uppercase tracking-[0.25em] transition ${f.label === l ? "border-gold-light text-gold-light" : tone === "dark" ? "border-ivory/20 text-ivory/60" : "border-ink/20 text-ink/60"}`}>
            {l}
          </button>
        ))}
      </div>
      <Field tone={tone} label="Full name" name="name" autoComplete="shipping name" value={f.fullName} onChange={set("fullName")} error={fe("fullName")} required />
      <Field tone={tone} label="Mobile for delivery" name="tel" type="tel" autoComplete="shipping tel-national" inputMode="tel" prefix="+91" value={f.phone} onChange={set("phone")} error={fe("phone")} required />
      <Field tone={tone} className="sm:col-span-2" label="House, building, street" name="address-line1" autoComplete="shipping address-line1" value={f.line1} onChange={set("line1")} error={fe("line1")} required />
      <Field tone={tone} label="Area, colony (optional)" name="address-line2" autoComplete="shipping address-line2" value={f.line2 ?? ""} onChange={set("line2")} error={fe("line2")} />
      <Field tone={tone} label="Landmark (optional)" name="landmark" value={f.landmark ?? ""} onChange={set("landmark")} error={fe("landmark")} />
      <Field tone={tone} label="PIN code" name="postal-code" autoComplete="shipping postal-code" inputMode="numeric" maxLength={6} value={f.pincode} onChange={(e) => setF((s) => ({ ...s, pincode: e.target.value.replace(/\D/g, "").slice(0, 6) }))} error={fe("pincode")} required />
      <Field tone={tone} label="City / town" name="address-level2" autoComplete="shipping address-level2" value={f.city} onChange={set("city")} error={fe("city")} required />
      <Select tone={tone} label="State" name="address-level1" autoComplete="shipping address-level1" value={f.state} onChange={set("state")} error={fe("state")} required className="sm:col-span-2">
        <option value="" disabled>
          Choose…
        </option>
        {INDIAN_STATES.map((s) => (
          <option key={s} value={s}>
            {s}
          </option>
        ))}
      </Select>
      <label className={`flex cursor-pointer items-center gap-3 text-sm sm:col-span-2 ${tone === "dark" ? "text-ivory/75" : "text-ink/75"}`}>
        <input type="checkbox" checked={f.isDefault} onChange={set("isDefault")} className="h-4 w-4 accent-[#ede8de]" />
        Make this my usual address
      </label>
      {err && !err.field && (
        <div className="sm:col-span-2">
          <Notice tone={tone}>{err.msg}</Notice>
        </div>
      )}
      <div className="flex flex-wrap gap-3 sm:col-span-2">
        <Button busy={busy} variant={tone === "dark" ? "gold" : "ink"}>
          {initial ? "Save changes" : "Save address"}
        </Button>
        {onCancel && (
          <Button type="button" variant="line" onClick={onCancel}>
            Cancel
          </Button>
        )}
      </div>
    </form>
  );
}
