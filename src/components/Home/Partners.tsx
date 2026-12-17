import { VinCheckBanner } from "@/components/CrossSell/VinCheckBanner";
import { partnersTitle } from "@/lib/vinCheckPromo";

/**
 * «Наши партнёры» на главной — баннер caranalizer.com (проверка авто из Кореи по VIN).
 * Решение владельца 17.12.2026: в каталоге баннер стоит в выдаче, которую собирает браузер,
 * и поисковик ссылку не видит; на главной блок рендерится на сервере, и ссылка есть в HTML.
 * Сам баннер и его тексты — `CrossSell/VinCheckBanner` и `lib/vinCheckPromo.ts`.
 */
export default function Partners({ lang }: { lang: string }) {
  return (
    <section className="px-4 pb-10 pt-4 sm:px-6" style={{ backgroundColor: "var(--axis-black)" }}>
      <div className="mx-auto max-w-7xl">
        <h2
          className="mb-4 text-center text-xs font-semibold uppercase tracking-[0.2em] md:mb-6 md:text-sm"
          style={{ color: "var(--axis-gray)" }}
        >
          {partnersTitle(lang)}
        </h2>
        <VinCheckBanner lang={lang} placement="home_partners" />
      </div>
    </section>
  );
}
