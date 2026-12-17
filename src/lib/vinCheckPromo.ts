/**
 * Кросс-промо caranalizer.com: проверка истории авто из Кореи по VIN.
 * Тексты — по локалям здесь, а не в словаре common: баннер стоит и в каталоге авто,
 * и на /parts, словарь `parts` каталог не подключает, а раздавать ключи глобально —
 * вес каждой страницы. Незнакомая локаль падает на английский.
 *
 * ⚠️ Источник страховых данных не называем (ни организацию, ни сервис) — решение
 * владельца caranalizer. «Корейская страховая история» — можно. Срок готовности отчёта
 * не обещаем. Цена — $6 за VIN, языки отчёта — русский и английский.
 * Бесплатная проверка после входа с 13.12.2026 — реестр экспорта и полная гибель;
 * затопление есть только в полном отчёте, в бесплатном пункте его не обещать.
 */

export type VinPromoPlacement = "parts_below_catalog" | "catalog_listing" | "home_partners";

export interface VinPromoCopy {
  badge: string;
  title: string;
  text: string;
  points: [string, string, string];
  cta: string;
}

const COPY: Record<string, VinPromoCopy> = {
  ru: {
    badge: "Проверка по VIN",
    title: "Покупаете авто из Кореи? Сначала проверьте его историю по VIN",
    text: "Корейская страховая история: аварии, ремонты, затопление, полная гибель, пробег и смены владельцев. Введите 17-значный VIN — марка, страна завода и модельный год появятся сразу.",
    points: [
      "Бесплатно сразу: марка, завод, год",
      "После бесплатного входа: реестр экспорта с пробегом и проверка на полную гибель",
      "Полный отчёт — $6 за VIN, на русском или английском",
    ],
    cta: "Проверить VIN",
  },
  en: {
    badge: "VIN check",
    title: "Buying a car from Korea? Check its history by VIN first",
    text: "Korean insurance history: accidents, repairs, flood damage, total loss, mileage and ownership changes. Enter the 17-character VIN — make, factory country and model year show instantly.",
    points: [
      "Free instantly: make, factory country, model year",
      "After a free sign-in: export registry with mileage and a total-loss check",
      "Full report — $6 per VIN, in English or Russian",
    ],
    cta: "Check a VIN",
  },
  ka: {
    badge: "VIN-ის შემოწმება",
    title: "კორეიდან ყიდულობთ ავტომობილს? ჯერ შეამოწმეთ მისი ისტორია VIN-ით",
    text: "კორეული სადაზღვევო ისტორია: ავარიები, რემონტი, დატბორვა, სრული განადგურება, გარბენი და მფლობელის ცვლილებები. შეიყვანეთ 17-სიმბოლოიანი VIN — მარკა, ქარხნის ქვეყანა და გამოშვების მოდელური წელი მაშინვე გამოჩნდება.",
    points: [
      "უფასოდ და მაშინვე: მარკა, ქარხანა, წელი",
      "უფასო შესვლის შემდეგ: ექსპორტის რეესტრი გარბენით და სრული განადგურება",
      "სრული ანგარიში — $6 თითო VIN-ზე, ინგლისურად ან რუსულად",
    ],
    cta: "VIN-ის შემოწმება",
  },
  ar: {
    badge: "فحص رقم الهيكل VIN",
    title: "تشتري سيارة من كوريا؟ افحص تاريخها برقم الهيكل VIN أولًا",
    text: "تاريخ التأمين الكوري: الحوادث والإصلاحات والغرق والتلف الكلي وقراءة العداد وتغيّر الملاك. أدخل رقم الهيكل المكوّن من 17 خانة، فتظهر العلامة التجارية وبلد المصنع وسنة الطراز فورًا.",
    points: [
      "مجانًا وفورًا: العلامة وبلد المصنع وسنة الطراز",
      "بعد تسجيل دخول مجاني: سجل التصدير مع قراءة العداد والتلف الكلي",
      "التقرير الكامل — 6 دولارات لكل VIN، بالإنجليزية أو الروسية",
    ],
    cta: "افحص رقم الهيكل",
  },
};

export function vinPromoCopy(lang: string): VinPromoCopy {
  return COPY[lang] ?? COPY.en;
}

/** Страница проверки у caranalizer — слаг свой на каждом языке; не ru и не ar → английская. */
export function vinPromoHref(lang: string, placement: VinPromoPlacement): string {
  const path =
    lang === "ru"
      ? "ru/proverka-avto-po-vin"
      : lang === "ar"
        ? "ar/koreancar-vin-check"
        : "en/koreancar-vin-check";
  return `https://caranalizer.com/${path}?utm_source=kaxis&utm_medium=${placement}&utm_campaign=vin_check`;
}

/** Заголовок блока на главной (`home_partners`). Незнакомая локаль → английский. */
const PARTNERS_TITLE: Record<string, string> = {
  ru: "Наши партнёры",
  en: "Our partners",
  ko: "파트너",
  ka: "ჩვენი პარტნიორები",
  ar: "شركاؤنا",
};

export function partnersTitle(lang: string): string {
  return PARTNERS_TITLE[lang] ?? PARTNERS_TITLE.en;
}
