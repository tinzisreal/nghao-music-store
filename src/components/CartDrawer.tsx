import React from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ShoppingBagIcon, Trash2Icon, XIcon, ArrowRightIcon, MusicIcon } from "lucide-react";
import { useCart } from "../contexts/CartContext";
import { formatPrice } from "../utils/format";
import { Track } from "../types/track";

interface CartDrawerProps {
  storeTracks?: Track[];
  onCheckout: (tracks: Track[]) => void;
}

export function CartDrawer({ storeTracks, onCheckout }: CartDrawerProps) {
  const { items, isCartOpen, closeCart, removeFromCart, clearCart, totalItems, totalPrice } = useCart();

  const soldOutIds = React.useMemo(() => {
    const set = new Set<string>();
    for (const item of items) {
      const live = storeTracks?.find((t) => t.id === item.id);
      if (live ? live.isSoldOut : item.isSoldOut) {
        set.add(item.id);
      }
    }
    return set;
  }, [items, storeTracks]);

  const hasSoldOut = soldOutIds.size > 0;

  const handleCheckout = () => {
    if (items.length === 0 || hasSoldOut) return;
    const checkoutItems = [...items];
    closeCart();
    onCheckout(checkoutItems);
  };

  return (
    <AnimatePresence>
      {isCartOpen && (
        <div className="fixed inset-0 z-[80] overflow-hidden">
          {/* Backdrop mờ che toàn bộ màn hình - kính mờ nhẹ */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={closeCart}
            className="fixed inset-0 bg-black/50 backdrop-blur-sm"
          />

          {/* Drawer trượt từ bên phải - cố định tuyệt đối bên phải toàn màn hình */}
          <motion.div
            initial={{ x: "100%" }}
            animate={{ x: 0 }}
            exit={{ x: "100%" }}
            transition={{ type: "spring", damping: 28, stiffness: 300 }}
            style={{ position: "fixed", top: 0, bottom: 0, right: 0, height: "100%" }}
            className="progressive-card-glass z-[85] flex w-full max-w-md flex-col !rounded-none sm:!rounded-l-[28px] !border-y-0 !border-r-0 border-l border-white/20 shadow-2xl text-white"
          >
            {/* Header */}
            <div className="flex shrink-0 items-center justify-between border-b border-white/10 bg-white/[0.02] px-6 py-4">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/10 text-white ring-1 ring-white/15">
                  <ShoppingBagIcon className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-white">Giỏ hàng của bạn</h2>
                  <p className="text-xs text-white/50">{totalItems} bài hát đã chọn</p>
                </div>
              </div>
              <button
                type="button"
                onClick={closeCart}
                className="flex h-8 w-8 items-center justify-center rounded-full bg-white/10 text-white transition-colors hover:bg-white/20"
                aria-label="Đóng giỏ hàng"
              >
                <XIcon className="h-5 w-5" />
              </button>
            </div>

            {/* List items */}
            <div className="flex-1 overflow-y-auto px-6 py-4">
              {items.length === 0 ? (
                <div className="flex h-full flex-col items-center justify-center text-center">
                  <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-white/5 text-white/40 ring-1 ring-white/10">
                    <ShoppingBagIcon className="h-8 w-8" />
                  </div>
                  <h3 className="mb-1 text-sm font-semibold text-white">Giỏ hàng đang trống</h3>
                  <p className="mb-6 max-w-xs text-xs leading-relaxed text-white/50">
                    Bạn chưa chọn bản beat nào. Hãy thêm các bài hát yêu thích vào giỏ để thanh toán cùng lúc!
                  </p>
                  <button
                    type="button"
                    onClick={closeCart}
                    className="inline-flex items-center gap-1.5 rounded-full bg-white px-4 py-2 text-xs font-semibold text-black transition-all hover:bg-white/90 active:scale-95"
                  >
                    Khám phá Beat ngay
                    <ArrowRightIcon className="h-3.5 w-3.5" />
                  </button>
                </div>
              ) : (
                <div className="space-y-3">
                  {items.map((track) => {
                    const isSoldOut = soldOutIds.has(track.id);
                    return (
                    <div
                      key={track.id}
                      className={`group flex items-center gap-3.5 rounded-2xl border p-3 transition-colors ${
                        isSoldOut
                          ? "border-rose-500/40 bg-rose-500/10"
                          : "border-white/10 bg-white/[0.04] hover:border-white/20 hover:bg-white/[0.08]"
                      }`}
                    >
                      {/* Bìa bài hát */}
                      <div className="relative h-14 w-14 flex-shrink-0 overflow-hidden rounded-xl bg-black/40 ring-1 ring-white/10">
                        {track.cover ? (
                          <img
                            src={track.cover}
                            alt={track.title}
                            className={`h-full w-full object-cover ${isSoldOut ? "opacity-55 grayscale" : ""}`}
                            loading="lazy"
                          />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center text-white/30">
                            <MusicIcon className="h-6 w-6" />
                          </div>
                        )}
                      </div>

                      {/* Chi tiết bài */}
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <h4 className="truncate text-sm font-semibold text-white">{track.title}</h4>
                          {isSoldOut && (
                            <span className="shrink-0 rounded bg-rose-500/25 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-rose-200 ring-1 ring-rose-400/40">
                              Sold Out
                            </span>
                          )}
                        </div>
                        <p className="truncate text-xs text-white/50">
                          {track.genre || "Instrumental"} {track.bpm ? `· ${track.bpm} BPM` : ""}
                        </p>
                        <p className="mt-0.5 text-xs font-semibold text-white/90">
                          {formatPrice(track.price)}
                        </p>
                      </div>

                      {/* Nút xóa */}
                      <button
                        type="button"
                        onClick={() => removeFromCart(track.id)}
                        className="flex h-8 w-8 items-center justify-center rounded-lg text-white/40 transition-colors hover:bg-red-500/20 hover:text-red-400"
                        title="Xóa khỏi giỏ"
                      >
                        <Trash2Icon className="h-4 w-4" />
                      </button>
                    </div>
                  );
                  })}
                </div>
              )}
            </div>

            {/* Footer - Kính mờ đồng bộ không còn nền đen kịt */}
            {items.length > 0 && (
              <div className="shrink-0 border-t border-white/10 bg-white/[0.03] p-6 backdrop-blur-xl">
                <div className="mb-4 space-y-1.5">
                  <div className="flex items-center justify-between text-xs text-white/60">
                    <span>Số lượng</span>
                    <span>{totalItems} bài hát</span>
                  </div>
                  <div className="flex items-center justify-between text-sm font-bold text-white">
                    <span>Tổng thanh toán</span>
                    <span className="text-xl font-bold text-white tabular-nums">
                      {formatPrice(totalPrice)}
                    </span>
                  </div>
                </div>

                {hasSoldOut && (
                  <p className="mb-3 rounded-xl border border-rose-500/35 bg-rose-500/15 px-3 py-2 text-xs text-rose-200">
                    Có bài hát đã hết hàng (Sold Out). Vui lòng xoá khỏi giỏ trước khi thanh toán.
                  </p>
                )}

                <button
                  type="button"
                  disabled={hasSoldOut}
                  onClick={handleCheckout}
                  className="relative flex w-full items-center justify-center gap-2 rounded-2xl bg-white py-3.5 text-sm font-semibold text-black shadow-xl transition-all duration-200 hover:bg-white/90 active:scale-[0.98] disabled:cursor-not-allowed disabled:bg-white/20 disabled:text-white/50"
                >
                  <ShoppingBagIcon className="h-4 w-4" />
                  {hasSoldOut ? "Vui lòng xoá bài Sold Out" : `Tiến hành thanh toán (${totalItems} bài)`}
                </button>

                <div className="mt-3 flex items-center justify-between">
                  <span className="text-[11px] text-white/40">
                    Quét 1 mã VietQR duy nhất · Tải file 320kbps ngay
                  </span>
                  <button
                    type="button"
                    onClick={clearCart}
                    className="text-[11px] text-white/40 underline-offset-2 hover:text-white hover:underline"
                  >
                    Xóa giỏ hàng
                  </button>
                </div>
              </div>
            )}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
