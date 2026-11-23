import React, { useEffect, useMemo, useState } from "react";
import {
  CheckIcon,
  CopyIcon,
  Loader2Icon,
  PencilIcon,
  PlusIcon,
  SearchIcon,
  SparklesIcon,
  TicketIcon,
  Trash2Icon,
  XIcon
} from "lucide-react";
import { toast } from "sonner";
import { Voucher, VoucherDiscountType, VoucherInput } from "../../types/store";
import { api, errorMessage } from "../../utils/api";
import { formatPrice } from "../../utils/format";
import { Field, inputClass } from "./Field";

function isVoucherExpired(v: Voucher): boolean {
  if (!v.expiresAt) return false;
  const s = v.expiresAt.trim();
  const ms = /^\d{4}-\d{2}-\d{2}$/.test(s)
    ? Date.parse(`${s}T23:59:59.999+07:00`)
    : Date.parse(s);
  return Number.isFinite(ms) && Date.now() > ms;
}

function isVoucherExhausted(v: Voucher): boolean {
  return Boolean(v.maxUses && v.maxUses > 0 && (v.usedCount || 0) >= v.maxUses);
}

function generateRandomCode(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let suffix = "";
  for (let i = 0; i < 6; i++) {
    suffix += chars[Math.floor(Math.random() * chars.length)];
  }
  return `NGHAO${suffix}`;
}

export function VoucherManager({ onCountChange }: { onCountChange?: (activeCount: number) => void }) {
  const [vouchers, setVouchers] = useState<Voucher[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [editing, setEditing] = useState<Voucher | null | "new">(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const loadVouchers = async () => {
    setLoading(true);
    try {
      const list = await api.getVouchers();
      setVouchers(list);
    } catch (err) {
      toast.error(errorMessage(err, "Không tải được danh sách voucher."));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadVouchers();
  }, []);

  const stats = useMemo(() => {
    const active = vouchers.filter((v) => v.active && !isVoucherExpired(v) && !isVoucherExhausted(v)).length;
    const totalUsed = vouchers.reduce((sum, v) => sum + (v.usedCount || 0), 0);
    return { total: vouchers.length, active, totalUsed };
  }, [vouchers]);

  useEffect(() => {
    onCountChange?.(stats.active);
  }, [stats.active, onCountChange]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q
      ? vouchers.filter((v) => `${v.code} ${v.note || ""}`.toLowerCase().includes(q))
      : vouchers;
  }, [vouchers, query]);

  const handleCopy = async (v: Voucher) => {
    try {
      await navigator.clipboard.writeText(v.code);
      setCopiedId(v.id);
      toast.success(`Đã sao chép mã ${v.code}`);
      window.setTimeout(() => setCopiedId((prev) => (prev === v.id ? null : prev)), 1500);
    } catch {
      /* ignore clipboard error */
    }
  };

  const handleToggleActive = async (v: Voucher) => {
    setBusyId(v.id);
    try {
      const updated = await api.updateVoucher(v.id, { active: !v.active });
      setVouchers((prev) => prev.map((item) => (item.id === v.id ? updated : item)));
      toast.success(updated.active ? `Đã bật mã ${updated.code}` : `Đã tạm tắt mã ${updated.code}`);
    } catch (err) {
      toast.error(errorMessage(err, "Không thể cập nhật trạng thái."));
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (v: Voucher) => {
    setBusyId(v.id);
    try {
      await api.deleteVoucher(v.id);
      setVouchers((prev) => prev.filter((item) => item.id !== v.id));
      toast.success(`Đã xoá mã ${v.code}`);
    } catch (err) {
      toast.error(errorMessage(err, "Xoá voucher thất bại."));
    } finally {
      setBusyId(null);
      setConfirmId(null);
    }
  };

  const handleSave = async (input: VoucherInput, id?: string) => {
    if (id) {
      const updated = await api.updateVoucher(id, input);
      setVouchers((prev) => prev.map((item) => (item.id === id ? updated : item)));
      toast.success(`Đã cập nhật mã ${updated.code}`);
    } else {
      const created = await api.createVoucher(input);
      setVouchers((prev) => [created, ...prev]);
      toast.success(`Đã tạo mã giảm giá ${created.code}`);
    }
    setEditing(null);
  };

  return (
    <section aria-labelledby="vouchers-title">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 id="vouchers-title" className="text-2xl font-semibold text-white">
            Voucher
          </h2>
          <p className="mt-1 text-sm text-white/55">
            {stats.total} mã giảm giá · Đang hoạt động {stats.active}/{stats.total} · Đã dùng {stats.totalUsed} lượt
          </p>
        </div>

        <div className="flex gap-3">
          <label className="flex flex-1 items-center gap-2 rounded-full bg-white/[0.06] px-4 py-2.5 ring-1 ring-inset ring-white/10 sm:w-64 sm:flex-none">
            <SearchIcon className="h-4 w-4 shrink-0 text-white/50" aria-hidden />
            <span className="sr-only">Tìm mã giảm giá</span>
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Tìm mã, ghi chú…"
              className="w-full min-w-0 bg-transparent text-sm text-white placeholder:text-white/40 focus:outline-none"
            />
          </label>
          <button
            type="button"
            onClick={() => setEditing("new")}
            className="flex shrink-0 items-center gap-2 rounded-full bg-white px-5 py-2.5 text-sm font-semibold text-black transition-transform duration-150 active:scale-95"
          >
            <PlusIcon className="h-4 w-4" aria-hidden />
            Tạo mã
          </button>
        </div>
      </div>

      <div className="mt-6 overflow-hidden rounded-3xl border border-white/10 bg-white/[0.02]">
        <div className="hidden grid-cols-[11rem_minmax(0,1fr)_9rem_6rem_7rem_7.5rem_6.5rem] items-center gap-4 border-b border-white/10 px-4 py-3 text-xs text-white/45 lg:grid">
          <span>Mã voucher</span>
          <span>Mức giảm &amp; Ghi chú</span>
          <span>Đơn tối thiểu</span>
          <span className="text-right">Đã dùng</span>
          <span>Hết hạn</span>
          <span>Trạng thái</span>
          <span />
        </div>

        {loading ? (
          <div className="flex items-center justify-center py-16 text-white/60">
            <Loader2Icon className="h-6 w-6 animate-spin" aria-hidden />
            <span className="ml-3 text-sm">Đang tải danh sách voucher…</span>
          </div>
        ) : filtered.length === 0 ? (
          <div className="flex flex-col items-center px-6 py-16 text-center">
            <TicketIcon className="h-8 w-8 text-white/40" aria-hidden />
            <p className="mt-3 text-white/70">
              {vouchers.length === 0 ? "Chưa có mã giảm giá nào." : "Không tìm thấy mã phù hợp."}
            </p>
            {vouchers.length === 0 && (
              <button
                type="button"
                onClick={() => setEditing("new")}
                className="mt-4 rounded-full bg-white px-5 py-2 text-sm font-semibold text-black"
              >
                Tạo voucher đầu tiên
              </button>
            )}
          </div>
        ) : (
          <ul className="divide-y divide-white/[0.06]">
            {filtered.map((v) => {
              const expired = isVoucherExpired(v);
              const exhausted = isVoucherExhausted(v);
              const busy = busyId === v.id;
              const confirming = confirmId === v.id;

              let statusLabel = "Đang chạy";
              let statusClass = "bg-emerald-500/20 text-emerald-300 hover:bg-emerald-500/30";
              if (!v.active) {
                statusLabel = "Đang tắt";
                statusClass = "bg-white/10 text-white/60 hover:bg-white/20";
              } else if (expired) {
                statusLabel = "Hết hạn";
                statusClass = "bg-rose-500/20 text-rose-300";
              } else if (exhausted) {
                statusLabel = "Hết lượt";
                statusClass = "bg-amber-500/20 text-amber-300";
              }

              return (
                <li
                  key={v.id}
                  className={`grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-4 py-3.5 transition-opacity duration-150 lg:grid-cols-[11rem_minmax(0,1fr)_9rem_6rem_7rem_7.5rem_6.5rem] lg:gap-4 ${
                    busy ? "opacity-60" : ""
                  }`}
                >
                  {/* Mã & nút copy */}
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="truncate rounded-xl bg-ember/20 px-2.5 py-1 font-mono text-xs font-bold tracking-wider text-ember ring-1 ring-ember/30">
                      {v.code}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleCopy(v)}
                      title="Sao chép mã"
                      className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-white/[0.06] text-white/70 transition-colors hover:bg-white/15 hover:text-white"
                    >
                      {copiedId === v.id ? (
                        <CheckIcon className="h-3.5 w-3.5 text-emerald-400" />
                      ) : (
                        <CopyIcon className="h-3.5 w-3.5" />
                      )}
                    </button>
                  </div>

                  {/* Mức giảm + mô tả (mobile cũng hiện ở đây) */}
                  <div className="col-span-2 min-w-0 lg:col-span-1">
                    <p className="text-sm font-medium text-white">
                      {v.discountType === "percent"
                        ? `Giảm ${v.discountValue}%`
                        : `Giảm ${formatPrice(v.discountValue)}`}
                      {v.discountType === "percent" && v.maxDiscount ? (
                        <span className="ml-1.5 text-xs font-normal text-white/55">
                          (tối đa {formatPrice(v.maxDiscount)})
                        </span>
                      ) : null}
                    </p>
                    <p className="truncate text-xs text-white/50">
                      {v.note || "Không có ghi chú"}
                      <span className="lg:hidden">
                        {" · "}
                        {v.usedCount || 0}/{v.maxUses || "∞"} lượt
                        {v.expiresAt ? ` · HSD ${v.expiresAt}` : ""}
                      </span>
                    </p>
                  </div>

                  {/* Đơn tối thiểu */}
                  <span className="hidden text-xs tabular-nums text-white/75 lg:block">
                    {v.minOrderAmount ? formatPrice(v.minOrderAmount) : "Mọi đơn"}
                  </span>

                  {/* Lượt dùng */}
                  <span className="hidden text-right text-xs font-medium tabular-nums text-white/85 lg:block">
                    {v.usedCount || 0} / {v.maxUses || "∞"}
                  </span>

                  {/* Hạn dùng */}
                  <span className="hidden text-xs tabular-nums text-white/70 lg:block">
                    {v.expiresAt || "Vô hạn"}
                  </span>

                  {/* Trạng thái */}
                  <div className="hidden lg:block">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleToggleActive(v)}
                      title="Bấm để bật/tắt mã này"
                      className={`rounded-full px-3 py-1 text-xs font-medium transition-colors ${statusClass}`}
                    >
                      {statusLabel}
                    </button>
                  </div>

                  {/* Hành động */}
                  <div className="col-start-2 row-start-1 flex items-center justify-end gap-1.5 lg:col-start-auto lg:row-start-auto">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleToggleActive(v)}
                      className={`rounded-full px-2.5 py-1 text-[11px] font-medium lg:hidden ${statusClass}`}
                    >
                      {statusLabel}
                    </button>
                    {confirming ? (
                      <>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleDelete(v)}
                          className="rounded-full bg-rose-500 px-2.5 py-1 text-xs font-semibold text-white"
                        >
                          Xoá
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmId(null)}
                          className="rounded-full bg-white/10 px-2.5 py-1 text-xs text-white/75"
                        >
                          Huỷ
                        </button>
                      </>
                    ) : (
                      <>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => setEditing(v)}
                          aria-label={`Sửa voucher ${v.code}`}
                          className="flex h-8 w-8 items-center justify-center rounded-full bg-white/[0.06] text-white/75 transition-colors hover:bg-white/15 hover:text-white"
                        >
                          <PencilIcon className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => setConfirmId(v.id)}
                          aria-label={`Xoá voucher ${v.code}`}
                          className="flex h-8 w-8 items-center justify-center rounded-full bg-white/[0.06] text-white/60 transition-colors hover:bg-rose-500/20 hover:text-rose-300"
                        >
                          <Trash2Icon className="h-3.5 w-3.5" />
                        </button>
                      </>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {editing && (
        <VoucherModal
          voucher={editing === "new" ? null : editing}
          onClose={() => setEditing(null)}
          onSave={handleSave}
        />
      )}
    </section>
  );
}

function VoucherModal({
  voucher,
  onClose,
  onSave
}: {
  voucher: Voucher | null;
  onClose: () => void;
  onSave: (input: VoucherInput, id?: string) => Promise<void>;
}) {
  const [code, setCode] = useState(voucher?.code ?? "");
  const [discountType, setDiscountType] = useState<VoucherDiscountType>(voucher?.discountType ?? "percent");
  const [discountValue, setDiscountValue] = useState(voucher ? String(voucher.discountValue) : "20");
  const [maxDiscount, setMaxDiscount] = useState(voucher?.maxDiscount ? String(voucher.maxDiscount) : "");
  const [minOrderAmount, setMinOrderAmount] = useState(voucher?.minOrderAmount ? String(voucher.minOrderAmount) : "");
  const [maxUses, setMaxUses] = useState(voucher?.maxUses ? String(voucher.maxUses) : "");
  const [expiresAt, setExpiresAt] = useState(voucher?.expiresAt ?? "");
  const [note, setNote] = useState(voucher?.note ?? "");
  const [active, setActive] = useState(voucher ? voucher.active : true);
  const [saving, setSaving] = useState(false);
  const [errMsg, setErrMsg] = useState("");

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrMsg("");

    const cleanCode = code.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, "");
    if (cleanCode.length < 2) {
      setErrMsg("Mã voucher phải có ít nhất 2 ký tự (chữ cái không dấu, số, - hoặc _).");
      return;
    }

    const val = Math.floor(Number(discountValue) || 0);
    if (val <= 0) {
      setErrMsg("Giá trị giảm phải lớn hơn 0.");
      return;
    }
    if (discountType === "percent" && val > 100) {
      setErrMsg("Mức giảm theo phần trăm tối đa là 100%.");
      return;
    }

    setSaving(true);
    try {
      await onSave(
        {
          code: cleanCode,
          discountType,
          discountValue: val,
          maxDiscount: discountType === "percent" && Number(maxDiscount) > 0 ? Math.floor(Number(maxDiscount)) : undefined,
          minOrderAmount: Number(minOrderAmount) > 0 ? Math.floor(Number(minOrderAmount)) : undefined,
          maxUses: Number(maxUses) > 0 ? Math.floor(Number(maxUses)) : undefined,
          expiresAt: expiresAt.trim() || undefined,
          note: note.trim() || undefined,
          active
        },
        voucher?.id
      );
    } catch (err) {
      setErrMsg(errorMessage(err, "Lưu voucher thất bại."));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/75 backdrop-blur-sm" onClick={() => !saving && onClose()} aria-hidden />
      <form
        onSubmit={submit}
        className="liquid-glass-strong relative z-10 max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-[28px] p-6 text-white shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-white/10 pb-4">
          <h3 className="text-lg font-semibold">
            {voucher ? `Sửa Voucher: ${voucher.code}` : "Tạo Voucher mới"}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-full bg-white/10 text-white hover:bg-white/20"
          >
            <XIcon className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-5 space-y-4">
          <Field label="Mã Voucher (Khách nhập khi thanh toán)" required>
            <div className="flex gap-2">
              <input
                type="text"
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, ""))}
                placeholder="VD: NOEL20, XMAS50K"
                maxLength={32}
                className={`${inputClass} font-mono uppercase tracking-wider`}
              />
              <button
                type="button"
                onClick={() => setCode(generateRandomCode())}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-2xl bg-white/10 px-3.5 text-xs font-medium text-white hover:bg-white/20"
              >
                <SparklesIcon className="h-3.5 w-3.5 text-ember" />
                Ngẫu nhiên
              </button>
            </div>
          </Field>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Loại giảm giá">
              <select
                value={discountType}
                onChange={(e) => setDiscountType(e.target.value as VoucherDiscountType)}
                className={`${inputClass} bg-[#18181b]`}
              >
                <option value="percent">Theo phần trăm (%)</option>
                <option value="fixed">Số tiền cố định (VNĐ)</option>
              </select>
            </Field>

            <Field label={discountType === "percent" ? "Mức giảm (%)" : "Số tiền giảm (VNĐ)"} required>
              <input
                type="number"
                min={1}
                max={discountType === "percent" ? 100 : undefined}
                value={discountValue}
                onChange={(e) => setDiscountValue(e.target.value)}
                placeholder={discountType === "percent" ? "20" : "50000"}
                className={inputClass}
              />
            </Field>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            {discountType === "percent" && (
              <Field label="Giảm tối đa (VNĐ)" hint="Để trống = không giới hạn">
                <input
                  type="number"
                  min={0}
                  value={maxDiscount}
                  onChange={(e) => setMaxDiscount(e.target.value)}
                  placeholder="VD: 100000"
                  className={inputClass}
                />
              </Field>
            )}

            <Field label="Đơn tối thiểu (VNĐ)" hint="Để trống = áp dụng mọi đơn">
              <input
                type="number"
                min={0}
                value={minOrderAmount}
                onChange={(e) => setMinOrderAmount(e.target.value)}
                placeholder="VD: 150000"
                className={inputClass}
              />
            </Field>

            <Field label="Giới hạn lượt dùng" hint="Để trống = không giới hạn">
              <input
                type="number"
                min={0}
                value={maxUses}
                onChange={(e) => setMaxUses(e.target.value)}
                placeholder="VD: 50"
                className={inputClass}
              />
            </Field>

            <Field label="Ngày hết hạn" hint="Để trống = vô thời hạn">
              <input
                type="date"
                value={expiresAt}
                onChange={(e) => setExpiresAt(e.target.value)}
                className={inputClass}
              />
            </Field>
          </div>

          <Field label="Mô tả / Ghi chú">
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="VD: Ưu đãi Giáng sinh 20% tất cả bản beat"
              maxLength={140}
              className={inputClass}
            />
          </Field>

          <label className="flex cursor-pointer items-center gap-3 rounded-2xl bg-white/[0.04] px-4 py-3 ring-1 ring-inset ring-white/10">
            <input
              type="checkbox"
              checked={active}
              onChange={(e) => setActive(e.target.checked)}
              className="h-4 w-4 accent-ember"
            />
            <div>
              <p className="text-sm font-medium text-white">Kích hoạt mã giảm giá ngay</p>
              <p className="text-xs text-white/50">Khách hàng có thể nhập mã này tại bước thanh toán.</p>
            </div>
          </label>

          {errMsg && (
            <p className="rounded-xl bg-rose-500/15 px-3.5 py-2 text-xs text-rose-300" role="alert">
              {errMsg}
            </p>
          )}
        </div>

        <div className="mt-6 flex justify-end gap-3 border-t border-white/10 pt-4">
          <button
            type="button"
            onClick={onClose}
            className="rounded-full px-5 py-2.5 text-sm text-white/70 hover:text-white"
          >
            Huỷ
          </button>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-full bg-white px-6 py-2.5 text-sm font-semibold text-black disabled:opacity-60"
          >
            {saving && <Loader2Icon className="h-4 w-4 animate-spin" />}
            {voucher ? "Lưu thay đổi" : "Tạo Voucher"}
          </button>
        </div>
      </form>
    </div>
  );
}
