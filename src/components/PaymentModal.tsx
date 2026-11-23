import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertCircleIcon,
  CheckCircle2Icon,
  CheckIcon,
  CopyIcon,
  CreditCardIcon,
  DownloadIcon,
  Loader2Icon,
  MailIcon,
  PhoneIcon,
  QrCodeIcon,
  SendIcon,
  TicketIcon,
  XIcon
} from "lucide-react";
import { useLanguage } from "../contexts/LanguageContext";
import { Track } from "../types/track";
import { Order, VoucherValidationResult } from "../types/store";
import { api, errorMessage } from "../utils/api";
import { formatPrice, vndToUsdEstimate } from "../utils/format";
import { PayPalCardCheckout } from "./PayPalCardCheckout";
import { useCart } from "../contexts/CartContext";

interface PaymentModalProps {
  track?: Track | null;
  tracks?: Track[] | null;
  onClose: () => void;
}

const EASE = [0.23, 1, 0.32, 1] as const;

export function PaymentModal({ track, tracks, onClose }: PaymentModalProps) {
  const activeTracks = useMemo(() => {
    if (tracks && tracks.length > 0) return tracks;
    if (track) return [track];
    return [];
  }, [track, tracks]);

  const primaryKey = activeTracks.map((t) => t.id).join("_");

  return (
    <AnimatePresence>
      {activeTracks.length > 0 && (
        <motion.div
          className="fixed inset-0 z-50 flex items-end justify-center p-0 sm:items-center sm:p-6"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2, ease: EASE }}>
          <div className="absolute inset-0 bg-black/75 backdrop-blur-md" onClick={onClose} aria-hidden />
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby="payment-title"
            initial={{ opacity: 0, scale: 0.96, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 20 }}
            transition={{ duration: 0.24, ease: EASE }}
            className="progressive-card-glass relative max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-t-[30px] px-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-3.5 text-white shadow-2xl sm:rounded-[32px] sm:p-6 md:p-7">
            <div aria-hidden className="mx-auto mb-3 h-1.5 w-11 rounded-full bg-white/20 sm:hidden" />
            <PaymentContent key={primaryKey} tracks={activeTracks} onClose={onClose} />
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

type Phase = "creating" | "ready" | "confirming" | "done" | "error";

function PaymentContent({ tracks, onClose }: { tracks: Track[]; onClose: () => void }) {
  const { t } = useLanguage();
  const { clearCart } = useCart();
  const isMulti = tracks.length > 1;
  const track = tracks[0];
  const totalTracksPrice = tracks.reduce((sum, t) => sum + Math.max(0, Math.floor(Number(t.price) || 0)), 0);
  const isFreeTrack = !isMulti && totalTracksPrice <= 0;
  const freeDownloadUrl = api.getFreeDownloadUrl(track.id);

  const [phase, setPhase] = useState<Phase>(isFreeTrack ? "done" : "creating");
  const [method, setMethod] = useState<"vietqr" | "card">("vietqr");
  const [order, setOrder] = useState<Order | null>(null);
  const [error, setError] = useState("");
  const [statusNote, setStatusNote] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [sendingEmail, setSendingEmail] = useState(false);
  const [emailFeedback, setEmailFeedback] = useState("");
  const [voucherInput, setVoucherInput] = useState("");
  const [appliedVoucher, setAppliedVoucher] = useState<VoucherValidationResult | null>(null);
  const [voucherLoading, setVoucherLoading] = useState(false);
  const [voucherError, setVoucherError] = useState("");

  // Tích nhận thông báo qua Gmail khi có bài mới (mặc định tích)
  const [subscribeNewsletter, setSubscribeNewsletter] = useState(true);
  const subscribeNewsletterRef = useRef(subscribeNewsletter);
  subscribeNewsletterRef.current = subscribeNewsletter;

  // Trạng thái tải nhạc Miễn phí
  const [freeEmail, setFreeEmail] = useState("");
  const [freeSubscribed, setFreeSubscribed] = useState(true);
  const [freeSubmitting, setFreeSubmitting] = useState(false);
  const [freeDownloaded, setFreeDownloaded] = useState(false);
  const [freeError, setFreeError] = useState("");

  const emailRef = useRef(email);
  emailRef.current = email;

  const phoneRef = useRef(phone);
  phoneRef.current = phone;

  const handlePayPalSuccess = useCallback((paidData: Partial<Order>) => {
    setOrder((prev) => ({ ...(prev || {}), ...paidData } as Order));
    setPhase("done");
    clearCart();
  }, [clearCart]);

  const handlePayPalError = useCallback((err: string) => {
    setError(err);
  }, []);

  const handleFreeDownloadSubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const cleanEmail = freeEmail.trim().toLowerCase();
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setFreeError("Vui lòng nhập đúng địa chỉ Gmail để nhận bài hát miễn phí.");
      return;
    }
    if (!freeSubscribed) {
      setFreeError("Vui lòng tích nhận thông báo bài mới để tải nhạc miễn phí.");
      return;
    }
    setFreeSubmitting(true);
    setFreeError("");
    try {
      await api.subscribeNewsletter({
        email: cleanEmail,
        source: "free_download",
        trackId: track.id,
        trackTitle: track.title,
        subscribeNewsletter: true
      });
      const link = document.createElement("a");
      link.href = freeDownloadUrl;
      link.download = `${track.title} - NGHAO Free.mp3`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      setFreeDownloaded(true);
    } catch (err) {
      setFreeError(errorMessage(err, "Không thể xử lý yêu cầu lúc này. Vui lòng thử lại."));
    } finally {
      setFreeSubmitting(false);
    }
  };


  const createOrder = useCallback(
    (voucherOverride?: string | null) => {
      if (isFreeTrack) return;
      setPhase("creating");
      setError("");
      setStatusNote("");
      const redirectUrl = typeof window !== "undefined" ? window.location.origin : undefined;
      const trackIds = tracks.map((t) => t.id);
      const codeToUse = voucherOverride !== undefined ? voucherOverride || undefined : undefined;
      api
        .createOrder(trackIds, redirectUrl, undefined, undefined, codeToUse)
        .then((o) => {
          setOrder(o);
          if (o.email) setEmail(o.email);
          if (o.phone) setPhone(o.phone);
          if (o.status === "paid") {
            setPhase("done");
            clearCart();
          } else {
            setPhase("ready");
          }
        })
        .catch((err: unknown) => {
          setError(errorMessage(err, t("orderError")));
          setPhase("error");
        });
      // eslint-disable-next-line react-hooks/exhaustive-deps
    },
    [tracks, isFreeTrack, clearCart]
  );

  useEffect(() => createOrder(null), [createOrder]);

  const handleApplyVoucher = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = voucherInput.trim().toUpperCase();
    if (!clean) {
      setVoucherError("Vui lòng nhập mã giảm giá.");
      return;
    }
    setVoucherLoading(true);
    setVoucherError("");
    try {
      const trackIds = tracks.map((t) => t.id);
      const res = await api.validateVoucher(clean, trackIds);
      setAppliedVoucher(res);
      setVoucherInput(res.voucher?.code || clean);
      if (method === "vietqr") {
        createOrder(res.voucher?.code || clean);
      }
    } catch (err) {
      setVoucherError(errorMessage(err, "Mã giảm giá không hợp lệ."));
    } finally {
      setVoucherLoading(false);
    }
  };

  const handleRemoveVoucher = () => {
    setAppliedVoucher(null);
    setVoucherInput("");
    setVoucherError("");
    if (method === "vietqr") {
      createOrder(null);
    }
  };

  // Tự động kiểm tra trạng thái đơn hàng từ webhook ApiPay (transaction.in) mỗi 3 giây
  useEffect(() => {
    if (isFreeTrack || !order || phase !== "ready") return;
    const currentOrderId = order.id;
    const timer = window.setInterval(() => {
      api
        .getOrder(currentOrderId)
        .then((updated) => {
          if (updated.status === "paid") {
            setOrder(updated);
            setPhase("done");
            clearCart();
            const cleanMail = emailRef.current.trim();
            const cleanPhone = phoneRef.current.trim();
            if (cleanMail && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanMail)) {
              api
                .confirmOrder(updated.id, cleanMail, cleanPhone, subscribeNewsletterRef.current)
                .then((res) => {
                  setOrder((prev) =>
                    prev
                      ? {
                          ...prev,
                          email: res.email || cleanMail,
                          phone: res.phone || cleanPhone
                        }
                      : prev
                  );
                  setEmailFeedback(
                    `Đã lưu Gmail (${cleanMail})${cleanPhone ? ` và SĐT (${cleanPhone})` : ""}. Nghao Producer sẽ gửi bản MP3 Full qua Gmail của bạn ngay sau khi đối soát!`
                  );
                })
                .catch(() => {});
            }
          } else if (
            updated.status === "underpaid" &&
            (updated.paidAmount !== order.paidAmount || order.status !== "underpaid")
          ) {
            setOrder(updated);
          }
        })
        .catch(() => {
          /* ignore background polling errors */
        });
    }, 3000);

    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isFreeTrack, order?.id, phase]);

  const confirm = () => {
    if (!order) return;
    const cleanEmail = email.trim();
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setError("Vui lòng nhập đúng địa chỉ Gmail để Nghao Producer gửi file MP3 Full sau khi thanh toán.");
      return;
    }
    const cleanPhone = phone.trim();
    if (!cleanPhone || cleanPhone.replace(/[^0-9]/g, "").length < 9) {
      setError("Vui lòng nhập số điện thoại liên hệ (hoặc Zalo) để Nghao Producer hỗ trợ bạn tốt nhất.");
      return;
    }
    setPhase("confirming");
    setError("");
    setStatusNote("");
    api
      .confirmOrder(order.id, cleanEmail, cleanPhone, subscribeNewsletter)
      .then((res) => {
        if (res?.status === "paid") {
          setOrder((prev) =>
            prev
              ? {
                  ...prev,
                  status: "paid",
                  email: res.email || cleanEmail,
                  phone: res.phone || cleanPhone,
                  emailSentAt: res.emailSentAt || prev.emailSentAt,
                  paidAmount: res.paidAmount ?? prev.paidAmount,
                  overpaidAmount: res.overpaidAmount ?? prev.overpaidAmount,
                  shortfallAmount: 0,
                  paymentResolution: res.paymentResolution ?? prev.paymentResolution
                }
              : prev
          );
          setEmailFeedback(
            `Đã ghi nhận Gmail (${cleanEmail}) và SĐT (${cleanPhone}). Nghao Producer sẽ kiểm tra đối soát và gửi bản nhạc Full qua Gmail của bạn!`
          );
          setPhase("done");
        } else {
          if (res?.status === "underpaid") {
            setOrder((prev) =>
              prev
                ? {
                    ...prev,
                    email: cleanEmail,
                    phone: cleanPhone,
                    status: "underpaid",
                    paidAmount: res.paidAmount ?? prev.paidAmount,
                    shortfallAmount: res.shortfallAmount ?? prev.shortfallAmount,
                    paymentResolution: "underpaid"
                  }
                : prev
            );
          } else {
            setOrder((prev) => (prev ? { ...prev, email: cleanEmail, phone: cleanPhone } : prev));
          }
          setStatusNote(
            `Đã lưu Gmail (${cleanEmail}) & SĐT (${cleanPhone}). Hệ thống đang chờ ngân hàng xác nhận giao dịch chuyển khoản...`
          );
          setPhase("ready");
        }
      })
      .catch((err: unknown) => {
        setError(errorMessage(err, t("confirmError")));
        setPhase("ready");
      });
  };

  const handleSaveEmailOnDone = () => {
    if (!order) return;
    const cleanEmail = email.trim() || order.email || "";
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setError("Vui lòng nhập đúng địa chỉ Gmail để nhận file MP3 Full.");
      return;
    }
    const cleanPhone = phone.trim() || order.phone || "";
    setSendingEmail(true);
    setError("");
    api
      .confirmOrder(order.id, cleanEmail, cleanPhone, subscribeNewsletter)
      .then((res) => {
        setOrder((prev) =>
          prev
            ? {
                ...prev,
                email: res.email || cleanEmail,
                phone: res.phone || cleanPhone,
                emailSentAt: res.emailSentAt || prev.emailSentAt
              }
            : prev
        );
        setEmailFeedback(
          `Đã cập nhật Gmail (${cleanEmail})${cleanPhone ? ` và SĐT (${cleanPhone})` : ""}. Nghao Producer sẽ gửi file MP3 Full qua Gmail này cho bạn!`
        );
      })
      .catch((err: unknown) => {
        setError(errorMessage(err, "Không thể cập nhật thông tin lúc này."));
      })
      .finally(() => {
        setSendingEmail(false);
      });
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [onClose]);

  if (isFreeTrack) {
    if (freeDownloaded) {
      return (
        <>
          <button
            type="button"
            onClick={onClose}
            aria-label={t("close")}
            className="absolute right-4 top-4 flex h-9 w-9 items-center justify-center rounded-full bg-white/10 text-white transition-colors duration-150 hover:bg-white/20">
            <XIcon className="h-4 w-4" aria-hidden />
          </button>

          <div className="flex flex-col items-center px-3 py-8 text-center sm:px-6 sm:py-10">
            <div className="flex h-14 w-14 items-center justify-center rounded-full bg-emerald-500/20 text-emerald-400 ring-1 ring-emerald-500/30">
              <CheckCircle2Icon className="h-8 w-8" />
            </div>
            <span className="mt-4 inline-flex items-center rounded-full bg-emerald-500/20 px-3 py-0.5 text-xs font-semibold text-emerald-300 ring-1 ring-emerald-500/30">
              Đã nhận bài hát miễn phí
            </span>
            <h2 id="payment-title" className="mt-3 text-xl font-semibold sm:text-2xl">
              {track.title}
            </h2>
            <p className="mt-2 max-w-md text-xs text-white/75 sm:text-sm leading-relaxed">
              Bản MP3 Full đang được tải về thiết bị của bạn. Chúng tôi cũng đã lưu Gmail <strong className="text-white">{freeEmail}</strong> để thông báo sớm nhất mỗi khi <strong>Nghao Producer</strong> ra mắt bài nhạc mới!
            </p>

            <div className="mt-6 flex flex-col sm:flex-row items-center gap-3">
              <a
                href={freeDownloadUrl}
                download={`${track.title} - NGHAO Free.mp3`}
                className="inline-flex items-center gap-2 rounded-full bg-ember px-6 py-3 text-sm font-semibold text-white shadow-lg shadow-ember/25 transition-transform duration-150 hover:scale-105 active:scale-95">
                <DownloadIcon className="h-4 w-4" aria-hidden />
                <span>Tải lại MP3 ({track.title})</span>
              </a>

              <button
                type="button"
                onClick={onClose}
                className="rounded-full bg-white/10 px-6 py-3 text-sm font-medium text-white transition-colors hover:bg-white/20">
                {t("backToMusic")}
              </button>
            </div>
          </div>
        </>
      );
    }

    return (
      <>
        <button
          type="button"
          onClick={onClose}
          aria-label={t("close")}
          className="absolute right-4 top-4 flex h-9 w-9 items-center justify-center rounded-full bg-white/10 text-white transition-colors duration-150 hover:bg-white/20">
          <XIcon className="h-4 w-4" aria-hidden />
        </button>

        <div className="flex flex-col items-center px-3 py-6 text-center sm:px-6 sm:py-8">
          <img
            src={track.cover}
            alt=""
            className="h-20 w-20 rounded-2xl object-cover shadow-lg ring-1 ring-white/15"
          />
          <span className="mt-3 inline-flex items-center rounded-full bg-emerald-500/20 px-3 py-0.5 text-xs font-semibold text-emerald-300 ring-1 ring-emerald-500/30">
            Bài hát Miễn phí · Tải MP3 Full
          </span>
          <h2 id="payment-title" className="mt-2.5 text-xl font-semibold sm:text-2xl">
            {track.title}
          </h2>
          <p className="mt-1.5 max-w-md text-xs text-white/70 sm:text-sm">
            Nhập Gmail và tích nhận thông báo để tải ngay bản MP3 Full chất lượng cao từ <strong>Nghao Producer</strong>.
          </p>

          <form onSubmit={handleFreeDownloadSubmit} className="mt-5 w-full max-w-md text-left space-y-3">
            <div>
              <label className="block text-xs font-medium text-white/85">
                <span className="flex items-center gap-1.5">
                  <MailIcon className="h-3.5 w-3.5 text-ember" aria-hidden />
                  <span>
                    Địa chỉ Gmail của bạn <span className="text-ember">*</span>
                  </span>
                </span>
              </label>
              <input
                type="email"
                required
                value={freeEmail}
                onChange={(e) => {
                  setFreeEmail(e.target.value);
                  if (freeError) setFreeError("");
                }}
                placeholder="nhapgmailcuaban@gmail.com"
                className="mt-1.5 w-full rounded-2xl bg-black/40 px-4 py-2.5 text-base sm:text-sm text-white ring-1 ring-inset ring-white/20 placeholder:text-white/35 focus:outline-none focus:ring-2 focus:ring-ember"
              />
            </div>

            <label className="flex items-start gap-2.5 cursor-pointer select-none group pt-1">
              <input
                type="checkbox"
                checked={freeSubscribed}
                onChange={(e) => {
                  setFreeSubscribed(e.target.checked);
                  if (freeError) setFreeError("");
                }}
                className="mt-0.5 h-4 w-4 shrink-0 rounded border-white/20 bg-black/40 text-ember focus:ring-ember cursor-pointer accent-ember"
              />
              <span className="text-xs text-white/80 group-hover:text-white transition-colors leading-snug">
                Nhận thông báo qua Gmail khi <strong>Nghao Producer</strong> ra mắt bài nhạc mới <span className="text-ember">*</span>
              </span>
            </label>

            {freeError && (
              <div
                className="flex items-center gap-2 rounded-xl bg-rose-500/15 border border-rose-500/30 px-3.5 py-2 text-xs text-rose-300"
                role="alert">
                <AlertCircleIcon className="h-4 w-4 shrink-0" />
                <span>{freeError}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={freeSubmitting}
              className="mt-2 w-full inline-flex items-center justify-center gap-2 rounded-full bg-ember px-6 py-3.5 text-sm font-semibold text-white shadow-lg shadow-ember/25 transition-transform duration-150 hover:scale-[1.02] active:scale-95 disabled:opacity-50">
              {freeSubmitting ? (
                <Loader2Icon className="h-4 w-4 animate-spin" />
              ) : (
                <DownloadIcon className="h-4 w-4" aria-hidden />
              )}
              <span>{freeSubmitting ? "Đang xử lý..." : "Xác nhận & Tải nhạc Miễn phí"}</span>
            </button>
          </form>

          <button
            type="button"
            onClick={onClose}
            className="mt-4 rounded-full bg-white/10 px-5 py-2 text-xs font-medium text-white/80 transition-colors hover:bg-white/20">
            {t("backToMusic")}
          </button>
        </div>
      </>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={onClose}
        aria-label={t("close")}
        className="absolute right-4 top-4 flex h-9 w-9 items-center justify-center rounded-full bg-white/10 text-white transition-colors duration-150 hover:bg-white/20">
        <XIcon className="h-4 w-4" aria-hidden />
      </button>

      {phase === "done" ? (
        <div className="flex flex-col items-center px-3 py-8 text-center sm:px-6 sm:py-10">
          <CheckCircle2Icon className="h-12 w-12 text-ember" aria-hidden />
          <h2 id="payment-title" className="mt-4 text-2xl font-semibold">
            {t("thanks")}
          </h2>
          <p className="mt-2 max-w-md text-sm text-white/75">
            {isMulti ? (
              <>
                Đơn hàng gồm <strong>{tracks.length} bài hát</strong> (
                {tracks.map((t) => t.title).join(", ")})
              </>
            ) : (
              <>
                Thanh toán bài hát <strong>{track.title}</strong>
              </>
            )}
            {order?.paymentMethod === "paypal_card" ? (
              <>
                {" "}qua <strong>Thẻ Quốc tế (Visa / Mastercard)</strong> (Số tiền:{" "}
                <span className="font-semibold text-emerald-400">
                  ${order.amountUsd || vndToUsdEstimate(order.amount || totalTracksPrice)} USD
                </span>
                )
              </>
            ) : (
              <>
                {" "}(Mã đơn:{" "}
                <code className="font-mono font-semibold text-ember">{order?.transferNote}</code>)
              </>
            )}{" "}
            đã được xác nhận thành công!
          </p>

          {isMulti && (
            <div className="mt-4 w-full max-w-md space-y-2">
              {tracks.map((t) => (
                <div
                  key={t.id}
                  className="flex items-center justify-between gap-3 rounded-2xl border border-white/10 bg-white/[0.04] p-3 text-left"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <img src={t.cover} alt="" className="h-10 w-10 shrink-0 rounded-lg object-cover" />
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-white">{t.title}</p>
                      <p className="truncate text-[11px] text-white/50">{formatPrice(t.price)}</p>
                    </div>
                  </div>
                  <span className="shrink-0 rounded-full bg-emerald-500/20 px-2.5 py-1 text-[11px] font-semibold text-emerald-400">
                    Đã thanh toán
                  </span>
                </div>
              ))}
            </div>
          )}

          {order && (order.overpaidAmount || 0) > 0 && (
            <div className="mt-4 max-w-md rounded-2xl border border-amber-400/30 bg-amber-400/10 px-4 py-3 text-xs leading-relaxed text-amber-200">
              Hệ thống ghi nhận bạn đã chuyển dư <strong>+{formatPrice(order.overpaidAmount || 0)}</strong> (Đã nhận{" "}
              <strong>{formatPrice(order.paidAmount || 0)}</strong> / Giá bài nhạc{" "}
              <strong>{formatPrice(order.amount)}</strong>). Nếu cần hỗ trợ hoàn tiền thừa, vui lòng nhắn Zalo{" "}
              <a href="https://zalo.me/0333025864" target="_blank" rel="noreferrer" className="font-semibold underline">
                0333 025 864
              </a>{" "}
              kèm mã <code className="font-mono font-semibold">{order.transferNote}</code>.
            </div>
          )}

          {/* Hộp thông báo nhận file MP3 Full qua Gmail & SĐT */}
          <div className="mt-5 w-full max-w-md rounded-3xl border border-ember/35 bg-ember/[0.08] p-5 text-left">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-ember/20 text-ember">
                <MailIcon className="h-5 w-5" aria-hidden />
              </div>
              <div className="min-w-0 flex-1">
                <h3 className="text-sm font-semibold text-white">Nhận bản nhạc Full qua Gmail & SĐT</h3>
                <p className="mt-1 text-xs leading-relaxed text-white/70">
                  Đối với bài nhạc có phí, <strong>Nghao Producer</strong> sẽ kiểm tra đơn hàng và gửi trực tiếp file nhạc gốc chất lượng cao qua Gmail hoặc liên hệ Zalo cho bạn.
                </p>
              </div>
            </div>

            <div className="mt-4 space-y-3">
              <div>
                <label className="block text-xs font-medium text-white/70">Gmail nhận file nhạc</label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="nhapgmailcuaban@gmail.com"
                  className="mt-1 w-full rounded-2xl bg-black/40 px-4 py-2.5 text-base sm:text-sm text-white ring-1 ring-inset ring-white/15 placeholder:text-white/35 focus:outline-none focus:ring-2 focus:ring-ember"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-white/70">Số điện thoại liên hệ (hoặc Zalo)</label>
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="0333 025 864"
                  className="mt-1 w-full rounded-2xl bg-black/40 px-4 py-2.5 text-base sm:text-sm text-white ring-1 ring-inset ring-white/15 placeholder:text-white/35 focus:outline-none focus:ring-2 focus:ring-ember"
                />
              </div>

              <label className="flex items-start gap-2.5 cursor-pointer select-none group pt-0.5">
                <input
                  type="checkbox"
                  checked={subscribeNewsletter}
                  onChange={(e) => setSubscribeNewsletter(e.target.checked)}
                  className="mt-0.5 h-4 w-4 shrink-0 rounded border-white/20 bg-black/40 text-ember focus:ring-ember cursor-pointer accent-ember"
                />
                <span className="text-xs text-white/75 group-hover:text-white transition-colors leading-snug">
                  Nhận thông báo qua Gmail khi <strong>Nghao Producer</strong> ra mắt bài nhạc mới
                </span>
              </label>

              <button
                type="button"
                disabled={sendingEmail}
                onClick={handleSaveEmailOnDone}
                className="w-full inline-flex items-center justify-center gap-1.5 rounded-2xl bg-ember px-4 py-2.5 text-xs font-semibold text-white shadow-lg shadow-ember/25 transition-transform hover:scale-[1.01] active:scale-95 disabled:opacity-50">
                {sendingEmail ? (
                  <Loader2Icon className="h-4 w-4 animate-spin" />
                ) : (
                  <SendIcon className="h-3.5 w-3.5" />
                )}
                <span>{order?.email ? "Cập nhật Gmail & Số điện thoại" : "Xác nhận Gmail & Số điện thoại"}</span>
              </button>
            </div>

            {emailFeedback && (
              <p className="mt-3 rounded-xl bg-emerald-500/15 px-3 py-2 text-xs text-emerald-300">{emailFeedback}</p>
            )}
            {!emailFeedback && (order?.email || order?.phone) && (
              <p className="mt-3 rounded-xl bg-emerald-500/15 px-3 py-2 text-xs text-emerald-300">
                ✓ Đã ghi nhận{order?.email ? <> Gmail <strong>{order.email}</strong></> : ""}{order?.phone ? <> · SĐT <strong>{order.phone}</strong></> : ""}. Nghao Producer sẽ gửi file nhạc cho bạn!
              </p>
            )}

            {error && (
              <p className="mt-3 text-xs text-ember" role="alert">
                {error}
              </p>
            )}
          </div>

          <button
            type="button"
            onClick={onClose}
            className="mt-6 rounded-full bg-white/10 px-6 py-2.5 text-sm font-medium text-white transition-colors hover:bg-white/20">
            {t("backToMusic")}
          </button>

          <div className="mt-5 flex flex-wrap items-center justify-center gap-2 text-xs text-white/55">
            <span>Hỗ trợ nhận file nhanh:</span>
            <a
              href="https://www.facebook.com/nghao205/"
              target="_blank"
              rel="noreferrer"
              className="rounded-full bg-white/[0.06] px-3 py-1 font-medium text-white/85 hover:bg-white/15">
              Facebook
            </a>
            <a
              href="https://www.tiktok.com/@nghao.wav"
              target="_blank"
              rel="noreferrer"
              className="rounded-full bg-white/[0.06] px-3 py-1 font-medium text-white/85 hover:bg-white/15">
              TikTok
            </a>
            <a
              href="https://zalo.me/0333025864"
              target="_blank"
              rel="noreferrer"
              className="rounded-full bg-ember/20 px-3 py-1 font-medium text-ember hover:bg-ember/30">
              Zalo 0333 025 864
            </a>
          </div>
        </div>
      ) : (
        <>
          <div className="flex items-center gap-3 pr-10">
            {isMulti ? (
              <div className="flex -space-x-4 overflow-hidden shrink-0">
                {tracks.slice(0, 3).map((t, idx) => (
                  <img
                    key={t.id}
                    src={t.cover}
                    alt=""
                    className="h-12 w-12 rounded-xl object-cover ring-2 ring-black/80"
                    style={{ zIndex: 10 - idx }}
                  />
                ))}
              </div>
            ) : (
              <img src={track.cover} alt="" className="h-12 w-12 rounded-xl object-cover shrink-0" />
            )}
            <div className="min-w-0">
              <h2 id="payment-title" className="truncate text-lg font-semibold">
                {isMulti ? `Thanh toán ${tracks.length} bài hát` : t("buyTitle", { title: track.title })}
              </h2>
              <p className="truncate text-sm text-white/60">
                {isMulti ? tracks.map((t) => t.title).join(", ") : `${track.album} · Gửi file Full qua Gmail`}
              </p>
            </div>
          </div>

          {/* Tabs chọn phương thức: VietQR vs Visa/Mastercard */}
          <div className="mt-4 grid grid-cols-2 gap-2 rounded-2xl bg-black/40 p-1 ring-1 ring-inset ring-white/10">
            <button
              type="button"
              onClick={() => {
                setMethod("vietqr");
                setError("");
              }}
              className={`flex items-center justify-center gap-2 rounded-xl py-2 px-3 text-xs font-semibold transition-all ${
                method === "vietqr"
                  ? "bg-white text-black shadow-md"
                  : "text-white/70 hover:text-white hover:bg-white/[0.06]"
              }`}>
              <QrCodeIcon className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">VietQR / Ngân hàng (VN)</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setMethod("card");
                setError("");
              }}
              className={`flex items-center justify-center gap-2 rounded-xl py-2 px-3 text-xs font-semibold transition-all ${
                method === "card"
                  ? "bg-white text-black shadow-md"
                  : "text-white/70 hover:text-white hover:bg-white/[0.06]"
              }`}>
              <CreditCardIcon className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">Visa / Mastercard (Quốc tế)</span>
            </button>
          </div>

          {/* Hộp nhập mã giảm giá (Voucher) */}
          <div className="mt-3 rounded-2xl border border-white/10 bg-white/[0.03] p-3">
            {appliedVoucher?.valid ? (
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs">
                  <TicketIcon className="h-4 w-4 shrink-0 text-emerald-400" />
                  <span className="rounded-lg bg-emerald-500/20 px-2 py-0.5 font-mono font-bold text-emerald-300 ring-1 ring-emerald-500/30">
                    {appliedVoucher.voucher?.code}
                  </span>
                  <span className="text-emerald-300">
                    Giảm {formatPrice(appliedVoucher.discountAmount)}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={handleRemoveVoucher}
                  className="rounded-full bg-white/10 px-3 py-1 text-xs text-white/75 transition-colors hover:bg-white/20 hover:text-white"
                >
                  Bỏ mã
                </button>
              </div>
            ) : (
              <form onSubmit={handleApplyVoucher} className="flex flex-col gap-2 sm:flex-row sm:items-center">
                <div className="relative flex-1">
                  <TicketIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-white/40" />
                  <input
                    type="text"
                    value={voucherInput}
                    onChange={(e) => {
                      setVoucherInput(e.target.value.toUpperCase());
                      if (voucherError) setVoucherError("");
                    }}
                    placeholder="Nhập mã giảm giá (nếu có)…"
                    className="w-full rounded-xl bg-black/35 py-2 pl-9 pr-3 text-xs uppercase tracking-wider text-white ring-1 ring-inset ring-white/15 placeholder:normal-case placeholder:tracking-normal placeholder:text-white/35 focus:outline-none focus:ring-2 focus:ring-ember"
                  />
                </div>
                <button
                  type="submit"
                  disabled={voucherLoading || !voucherInput.trim()}
                  className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-white/15 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-white/25 disabled:opacity-45"
                >
                  {voucherLoading && <Loader2Icon className="h-3.5 w-3.5 animate-spin" />}
                  Áp dụng
                </button>
              </form>
            )}
            {voucherError && (
              <p className="mt-1.5 text-xs text-rose-300" role="alert">
                {voucherError}
              </p>
            )}
          </div>

          {method === "card" ? (
            <div className="mt-5">
              <PayPalCardCheckout
                track={track}
                voucherCode={appliedVoucher?.valid ? appliedVoucher.voucher?.code : undefined}
                finalAmountVnd={appliedVoucher?.valid ? appliedVoucher.finalAmount : undefined}
                email={email}
                onEmailChange={setEmail}
                phone={phone}
                onPhoneChange={setPhone}
                onSuccess={handlePayPalSuccess}
                onError={handlePayPalError}
              />
            </div>
          ) : (
            <>
              {phase === "creating" && (
                <div className="flex flex-col items-center py-20 text-white/70" role="status">
                  <Loader2Icon className="h-6 w-6 animate-spin" aria-hidden />
                  <p className="mt-3 text-sm">{t("creatingOrder")}</p>
                </div>
              )}

              {phase === "error" && (
                <div className="flex flex-col items-center py-16 text-center" role="alert">
                  <AlertCircleIcon className="h-8 w-8 text-ember" aria-hidden />
                  <p className="mt-3 max-w-sm text-white/75">{error}</p>
                  <button
                    type="button"
                    onClick={() => createOrder(appliedVoucher?.valid ? appliedVoucher.voucher?.code : null)}
                    className="mt-6 rounded-full bg-white px-5 py-2.5 text-sm font-semibold text-black">
                    {t("retry")}
                  </button>
                </div>
              )}

              {order && (phase === "ready" || phase === "confirming") && (
                <div className="mt-4 grid gap-4 sm:mt-6 sm:gap-6 md:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] md:gap-8">
                  <div className="flex flex-col items-center">
                    <div className="w-full max-w-[200px] rounded-3xl bg-white p-2.5 sm:max-w-[270px] sm:p-3">
                      <img
                        src={order.qrUrl}
                        alt={t("qrAlt", { price: formatPrice(order.amount) })}
                        className="aspect-square w-full object-contain"
                      />
                    </div>
                    <p className="mt-2.5 text-center text-xs text-white/60 sm:mt-3 sm:text-sm">{t("scanQr")}</p>
                    {order.payUrl && (
                      <a
                        href={order.payUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="mt-2.5 inline-flex items-center gap-1.5 rounded-full bg-white/10 px-4 py-1.5 text-xs font-medium text-white/90 transition-colors hover:bg-white/20 sm:mt-3">
                        Mở cổng thanh toán bảo mật ↗
                      </a>
                    )}
                  </div>

                  <div className="flex flex-col">
                    <p className="text-xs text-white/60 sm:text-sm">{t("amount")}</p>
                    <div className="flex flex-wrap items-baseline gap-2.5">
                      <p className="text-2xl font-semibold tabular-nums text-ember sm:text-3xl">
                        {formatPrice(order.amount)}
                      </p>
                      {(order.discountAmount || 0) > 0 && order.originalAmount ? (
                        <>
                          <span className="text-sm text-white/40 line-through tabular-nums">
                            {formatPrice(order.originalAmount)}
                          </span>
                          <span className="rounded-full bg-emerald-500/20 px-2 py-0.5 text-[11px] font-semibold text-emerald-300">
                            -{formatPrice(order.discountAmount || 0)}
                          </span>
                        </>
                      ) : null}
                    </div>

                    {order.status === "underpaid" && (order.shortfallAmount || 0) > 0 && (
                      <div
                        className="mt-3 rounded-2xl border border-amber-400/40 bg-amber-400/15 p-3.5 text-xs leading-relaxed text-amber-200"
                        role="alert">
                        <div className="flex items-center gap-1.5 font-semibold text-amber-300">
                          <AlertCircleIcon className="h-4 w-4 shrink-0" />
                          <span>Phát hiện chuyển khoản thiếu!</span>
                        </div>
                        <p className="mt-1">
                          Đã nhận: <strong>{formatPrice(order.paidAmount || 0)}</strong> · Còn thiếu:{" "}
                          <strong className="text-white">{formatPrice(order.shortfallAmount || 0)}</strong>
                        </p>
                        <p className="mt-1 text-white/80">
                          Vui lòng chuyển thêm đúng <strong>{formatPrice(order.shortfallAmount || 0)}</strong> với nội dung{" "}
                          <code className="rounded bg-black/40 px-1.5 py-0.5 font-mono text-ember">
                            {order.transferNote}
                          </code>{" "}
                          để hệ thống tự động cộng dồn và gửi nhạc qua Gmail.
                        </p>
                      </div>
                    )}

                    <dl className="mt-5 divide-y divide-white/10 border-y border-white/10">
                      <InfoRow label={t("bank")} value={order.bank?.bankName || "MBBank"} />
                      <InfoRow
                        label={t("accountNo")}
                        value={order.bank?.accountNo || ""}
                        copyLabel={t("copy", { label: t("accountNo") })}
                      />
                      <InfoRow label={t("accountName")} value={order.bank?.accountName || ""} />
                      <InfoRow
                        label={t("transferNote")}
                        value={order.transferNote}
                        copyLabel={t("copy", { label: t("transferNote") })}
                        highlight
                      />
                    </dl>

                    <label className="mt-4 block">
                      <span className="flex items-center gap-1.5 text-xs font-medium text-white/85 sm:text-sm">
                        <MailIcon className="h-3.5 w-3.5 text-ember" aria-hidden />
                        <span>
                          Gmail nhận bản nhạc MP3 Full <span className="text-ember">*</span>
                        </span>
                      </span>
                      <input
                        type="email"
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="nhapgmailcuaban@gmail.com"
                        className="mt-1.5 w-full rounded-2xl bg-black/35 px-4 py-2.5 text-base sm:text-sm text-white ring-1 ring-inset ring-white/20 placeholder:text-white/35 focus:outline-none focus:ring-2 focus:ring-ember"
                      />
                      <span className="mt-1 block text-[11px] text-white/50">
                        Sau khi chuyển khoản thành công, Nghao Producer sẽ gửi bản MP3 Full vào Gmail này của bạn.
                      </span>
                    </label>

                    <label className="mt-3 block">
                      <span className="flex items-center gap-1.5 text-xs font-medium text-white/85 sm:text-sm">
                        <PhoneIcon className="h-3.5 w-3.5 text-ember" aria-hidden />
                        <span>
                          Số điện thoại liên hệ (hoặc Zalo) <span className="text-ember">*</span>
                        </span>
                      </span>
                      <input
                        type="tel"
                        required
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="0333 025 864"
                        className="mt-1.5 w-full rounded-2xl bg-black/35 px-4 py-2.5 text-base sm:text-sm text-white ring-1 ring-inset ring-white/20 placeholder:text-white/35 focus:outline-none focus:ring-2 focus:ring-ember"
                      />
                      <span className="mt-1 block text-[11px] text-white/50">
                        Để Nghao Producer liên hệ hỗ trợ hoặc gửi file qua Zalo nếu cần thiết.
                      </span>
                    </label>

                    <label className="mt-3 flex items-start gap-2.5 cursor-pointer select-none group">
                      <input
                        type="checkbox"
                        checked={subscribeNewsletter}
                        onChange={(e) => setSubscribeNewsletter(e.target.checked)}
                        className="mt-0.5 h-4 w-4 shrink-0 rounded border-white/20 bg-black/40 text-ember focus:ring-ember cursor-pointer accent-ember"
                      />
                      <span className="text-xs text-white/75 group-hover:text-white transition-colors leading-snug">
                        Nhận thông báo qua Gmail khi <strong>Nghao Producer</strong> ra mắt bài nhạc mới
                      </span>
                    </label>

                    {error && (
                      <p className="mt-3 text-sm text-ember" role="alert">
                        {error}
                      </p>
                    )}

                    {statusNote && !error && (
                      <div
                        className="mt-3 flex items-center gap-2 rounded-xl bg-ember/15 px-3 py-2 text-xs text-ember"
                        role="status">
                        <Loader2Icon className="h-3.5 w-3.5 shrink-0 animate-spin" aria-hidden />
                        <span>{statusNote}</span>
                      </div>
                    )}

                    <button
                      type="button"
                      disabled={phase === "confirming"}
                      onClick={confirm}
                      className="mt-4 flex items-center justify-center gap-2 rounded-full bg-white px-6 py-3 text-sm font-semibold text-black transition-transform duration-150 hover:scale-[1.02] active:scale-95 disabled:cursor-not-allowed disabled:opacity-50">
                      {phase === "confirming" && <Loader2Icon className="h-4 w-4 animate-spin" aria-hidden />}
                      {phase === "confirming"
                        ? "Đang kiểm tra & lưu thông tin..."
                        : "Tôi đã chuyển khoản — Xác nhận Gmail & SĐT nhận nhạc"}
                    </button>

                    <div className="mt-3 rounded-2xl bg-white/[0.04] p-3 text-center ring-1 ring-inset ring-white/10">
                      <p className="text-xs text-white/70">Gặp vấn đề khi thanh toán hoặc nhận Gmail? Liên hệ ngay:</p>
                      <div className="mt-1.5 flex flex-wrap items-center justify-center gap-3 text-xs font-medium">
                        <a
                          href="https://zalo.me/0333025864"
                          target="_blank"
                          rel="noreferrer"
                          className="text-ember underline hover:text-white">
                          Zalo: 0333 025 864
                        </a>
                        <span className="text-white/25">·</span>
                        <a
                          href="https://www.facebook.com/nghao205/"
                          target="_blank"
                          rel="noreferrer"
                          className="text-white/85 underline hover:text-ember">
                          Facebook
                        </a>
                        <span className="text-white/25">·</span>
                        <a
                          href="https://www.tiktok.com/@nghao.wav"
                          target="_blank"
                          rel="noreferrer"
                          className="text-white/85 underline hover:text-ember">
                          TikTok
                        </a>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </>
          )}
        </>
      )}
    </>
  );
}

function InfoRow({
  label,
  value,
  copyLabel,
  highlight
}: {
  label: string;
  value: string;
  copyLabel?: string;
  highlight?: boolean;
}) {
  const [copied, setCopied] = useState(false);
  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="flex items-center justify-between gap-3 py-2.5">
      <dt className="text-sm text-white/60">{label}</dt>
      <dd className="flex min-w-0 items-center gap-2">
        <span className={`truncate text-sm font-medium tabular-nums ${highlight ? "text-ember" : "text-white"}`}>
          {value}
        </span>
        {copyLabel && (
          <button
            type="button"
            onClick={handleCopy}
            aria-label={copyLabel}
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white/10 text-white transition-colors duration-150 hover:bg-white/20">
            {copied ? (
              <CheckIcon className="h-3.5 w-3.5 text-ember" aria-hidden />
            ) : (
              <CopyIcon className="h-3.5 w-3.5" aria-hidden />
            )}
          </button>
        )}
      </dd>
    </div>
  );
}