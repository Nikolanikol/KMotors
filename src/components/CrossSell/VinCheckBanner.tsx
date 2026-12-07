"use client";
import { useCallback, useRef } from "react";
import { ArrowRight, Check } from "lucide-react";
import { vinPromoCopy, vinPromoHref, type VinPromoPlacement } from "@/lib/vinCheckPromo";
import { trackEvent } from "@/utils/gtag";
import { clarityEvent } from "@/utils/clarity";

/**
 * Кросс-промо второго магазина — caranalizer.com, проверка истории авто из Кореи
 * по VIN. Обратная половина обмена: у них наверху стоит янтарная полоса на
 * kmotors.shop. Два места: под каталогом запчастей (`parts_below_catalog`) и внутри
 * выдачи каталога авто (`catalog_listing`, компактнее, на всю ширину сетки).
 *
 * Цвета — чужие, из палитры caranalizer; стили в globals.css (.cz-*).
 * Тексты и ссылки — `lib/vinCheckPromo.ts`: все локали сайта, без словаря.
 */

/** Системная настройка «меньше движения» — наклон и блик тогда не включаем. */
const prefersReducedMotion = () =>
  typeof window !== "undefined" &&
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

export function VinCheckBanner({
  lang,
  placement,
  className = "",
}: {
  lang: string;
  placement: VinPromoPlacement;
  className?: string;
}) {
  const copy = vinPromoCopy(lang);
  const href = vinPromoHref(lang, placement);
  const compact = placement === "catalog_listing";

  const cardRef = useRef<HTMLAnchorElement>(null);
  const glossRef = useRef<HTMLSpanElement>(null);

  // Тот же эффект, что у карточек авто (CarCard): наклон в перспективе за
  // курсором + блик, привязанный к его позиции. Коэффициенты НОРМИРОВАНЫ по
  // размеру блока, а не взяты из CarCard как есть: там наклон считается от
  // пикселей до центра, и на полосе в 1232px это дало бы ~15° — баннер
  // выворачивало бы вместе с текстом.
  const handleMouseMove = useCallback((e: React.MouseEvent<HTMLAnchorElement>) => {
    const card = cardRef.current;
    const gloss = glossRef.current;
    if (!card || !gloss || prefersReducedMotion()) return;
    const rect = card.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width;
    const py = (e.clientY - rect.top) / rect.height;
    card.style.transform = `perspective(1200px) rotateX(${(0.5 - py) * 4}deg) rotateY(${
      (px - 0.5) * 4
    }deg) scale3d(1.008, 1.008, 1.008)`;
    gloss.style.background = `radial-gradient(340px circle at ${px * 100}% ${
      py * 100
    }%, rgba(255,255,255,0.10) 0%, rgba(251,191,36,0.06) 35%, transparent 65%)`;
  }, []);

  const handleMouseEnter = useCallback((e: React.MouseEvent<HTMLAnchorElement>) => {
    if (prefersReducedMotion()) return;
    e.currentTarget.style.boxShadow = "0 26px 70px -30px rgba(245,158,11,0.45)";
  }, []);

  const handleMouseLeave = useCallback(() => {
    const card = cardRef.current;
    const gloss = glossRef.current;
    if (card) {
      card.style.transform = "perspective(1200px) rotateX(0deg) rotateY(0deg) scale3d(1,1,1)";
      card.style.boxShadow = "";
    }
    if (gloss) gloss.style.background = "transparent";
  }, []);

  const onClick = () => {
    trackEvent("cross_sell_click", { store: "caranalizer", placement });
    clarityEvent("cross_sell_caranalizer");
  };

  return (
    <a
      ref={cardRef}
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      onClick={onClick}
      onMouseMove={handleMouseMove}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
      className={`cz-banner group relative block overflow-hidden rounded-2xl border text-left shadow-[0_24px_60px_-32px_rgba(0,0,0,0.95)] ${className}`}
      style={{
        transformStyle: "preserve-3d",
        transition:
          "transform 0.45s cubic-bezier(0.16,1,0.3,1), box-shadow 0.45s ease, border-color 0.3s ease",
      }}
    >
      <span className="cz-orb cz-orb-amber" aria-hidden="true" />
      <span className="cz-orb cz-orb-blue" aria-hidden="true" />
      <span className="cz-shine" aria-hidden="true" />
      {/* Блик за курсором — рисуется поверх содержимого, клики не перехватывает */}
      <span
        ref={glossRef}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-20 rounded-2xl transition-[background] duration-200"
      />

      <div
        className={`relative flex flex-col gap-4 p-4 sm:p-6 lg:flex-row lg:items-center lg:gap-8 ${
          compact ? "" : "sm:gap-6 sm:p-7 lg:gap-10"
        }`}
      >
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-3">
            {/* Подпись логотипа: у них «Car» синий, «analizer» светлый */}
            <span className="text-[15px] font-bold tracking-tight">
              <span className="text-[#60a5fa]">Car</span>
              <span className="text-[#f8fafc]">analizer</span>
            </span>
            <span className="rounded-full border border-[#f59e0b]/50 bg-[#f59e0b]/15 px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.14em] text-[#fbbf24]">
              {copy.badge}
            </span>
          </div>

          <h2
            className={`mt-3 font-bold leading-snug text-[#f8fafc] sm:leading-tight ${
              compact ? "text-[17px] sm:text-[22px]" : "text-[17px] sm:text-[26px]"
            }`}
          >
            {copy.title}
          </h2>
          {/* На телефоне описание съедает пол-экрана — там баннер держится на
              заголовке и кнопке */}
          <p className="mt-2 hidden max-w-[70ch] text-[13px] leading-relaxed text-[#94a3b8] sm:block sm:text-sm">
            {copy.text}
          </p>

          <ul
            className={`mt-4 flex-col gap-1.5 text-[12px] text-[#94a3b8] sm:flex sm:flex-row sm:flex-wrap sm:gap-x-6 ${
              compact ? "hidden" : "flex"
            }`}
          >
            {copy.points.map((p) => (
              <li key={p} className="flex items-start gap-1.5">
                <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#fbbf24]" aria-hidden="true" />
                {p}
              </li>
            ))}
          </ul>
        </div>

        <div className="shrink-0 lg:w-[240px]">
          <span className="flex h-12 items-center justify-center gap-2 rounded-xl bg-[linear-gradient(135deg,#fbbf24_0%,#f59e0b_45%,#d97706_100%)] px-6 text-[15px] font-bold text-[#0b0f1a] shadow-[0_14px_30px_-14px_rgba(245,158,11,0.95)] transition-[filter,transform] group-hover:brightness-110">
            {copy.cta}
            <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1 rtl:rotate-180" />
          </span>
          <span className="mt-2 block text-center text-[11px] text-[#64748b]">caranalizer.com</span>
        </div>
      </div>
    </a>
  );
}
