"use client";

import { useState, useEffect } from "react";
import { useParams, useRouter } from "next/navigation";
import { useTranslation } from "react-i18next";
// Текст статьи рисуется на сервере. До 09.12.2026 здесь был
// dynamic(..., { ssr: false }): в HTML уходили только заголовок и анонс, а статья
// появлялась после выполнения JS — Bingbot, Яндекс и ИИ-краулеры (без JS) видели
// все 78 статей пустыми.
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import Link from "next/link";
import { BlogPost } from "@/types/blog";
import { ArrowLeft, Calendar, Tag, ChevronDown, ChevronUp } from "lucide-react";
import CarRequestForm from "@/components/Catalog/CarDetail/CarRequestForm";
import Breadcrumb from "@/components/Breadcrumb";
import { useCountry } from "@/hooks/useCountry";

interface Props {
  initialPost?: BlogPost | null;
}

const CATEGORY_LABELS: Record<string, string> = {
  news: "blog.news",
  guide: "blog.guides",
  review: "blog.reviews",
  other: "blog.other",
};

function formatDate(iso: string, lang: string) {
  try {
    return new Date(iso).toLocaleDateString(
      lang === "ko" ? "ko-KR" : lang === "en" ? "en-US" : "ru-RU",
      { day: "numeric", month: "long", year: "numeric" }
    );
  } catch {
    return iso;
  }
}

export default function BlogPostPage({ initialPost }: Props) {
  const { slug } = useParams<{ slug: string }>();
  const router = useRouter();
  const { t, i18n } = useTranslation();
  const lang = i18n.language as "ru" | "en" | "ko";
  const { isCatalogBlocked } = useCountry();

  const [post, setPost] = useState<BlogPost | null>(initialPost ?? null);
  const [loading, setLoading] = useState(!initialPost);
  const [notFound, setNotFound] = useState(false);
  const [ctaOpen, setCtaOpen] = useState(false);

  useEffect(() => {
    if (initialPost) return;
    if (!slug) return;
    setLoading(true);
    fetch(`/api/blog/${slug}?lang=${lang}`)
      .then((res) => {
        if (res.status === 404) {
          setNotFound(true);
          return null;
        }
        return res.json();
      })
      .then((data) => {
        if (data) setPost(data);
      })
      .catch(() => setNotFound(true))
      .finally(() => setLoading(false));
  }, [slug, lang, initialPost]);

  if (loading) {
    return (
      <main className="min-h-screen" style={{ backgroundColor: "var(--axis-black)" }}>
        <div className="max-w-3xl mx-auto px-4 py-12 animate-pulse space-y-6">
          {[32, 64, 48, 32].map((h, i) => (
            <div key={i} className={`h-${h} rounded-2xl`} style={{ backgroundColor: "var(--axis-charcoal)" }} />
          ))}
        </div>
      </main>
    );
  }

  if (notFound || !post) {
    return (
      <main className="min-h-screen flex flex-col items-center justify-center gap-4 text-center px-4"
        style={{ backgroundColor: "var(--axis-black)" }}>
        <p className="text-xl font-semibold" style={{ color: "var(--axis-white)" }}>404</p>
        <p style={{ color: "var(--axis-gray)" }}>{t("blog.notFound", "Статья не найдена")}</p>
        <Link href={`/${lang}/blog`}
          className="mt-2 inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium text-[var(--axis-bronze)] transition hover:bg-[var(--axis-bronze)]/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgba(182,119,73,0.6)]">
          <ArrowLeft className="w-4 h-4" />
          {t("blog.backToBlog")}
        </Link>
      </main>
    );
  }

  return (
    <main className="min-h-screen" style={{ backgroundColor: "var(--axis-black)" }}>
      {/* Breadcrumb */}
      <div className="glass-effect px-4 pt-4 pb-3">
        <div className="max-w-3xl mx-auto">
          <Breadcrumb items={[
            { label: "K-Axis", href: `/${lang}/` },
            { label: t("blog.title"), href: `/${lang}/blog` },
            { label: post.title },
          ]} />
        </div>
      </div>

      {/* Cover */}
      {post.cover_url ? (
        <div className="w-full h-64 md:h-80 overflow-hidden">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={post.cover_url} alt={post.title} className="w-full h-full object-cover" width="1200" height="630" />
        </div>
      ) : (
        <div className="w-full h-16 glass-effect" />
      )}

      <div className="max-w-3xl mx-auto px-4 py-10">
        <Link href={`/${lang}/blog`}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 -ml-3 mb-6 rounded-lg text-sm font-medium text-[var(--axis-bronze)] transition hover:bg-[var(--axis-bronze)]/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgba(182,119,73,0.6)]">
          <ArrowLeft className="w-4 h-4" />
          {t("blog.backToBlog")}
        </Link>

        <article className="rounded-2xl overflow-hidden"
          style={{ backgroundColor: "var(--axis-charcoal)", border: "1px solid rgba(74,74,74,0.3)" }}>
          <div className="p-6 md:p-10 space-y-6">
            {/* Meta */}
            <div className="flex flex-wrap items-center gap-3 text-sm" style={{ color: "var(--axis-gray)" }}>
              <span className="flex items-center gap-1.5">
                <Calendar className="w-4 h-4" style={{ color: "var(--axis-orange)" }} />
                {formatDate(post.published_at, lang)}
              </span>
              <span className="px-3 py-0.5 rounded-full font-medium text-xs"
                style={{ backgroundColor: "rgba(182,119,73,0.1)", color: "var(--axis-orange)" }}>
                {t(CATEGORY_LABELS[post.category] || "blog.other")}
              </span>
            </div>

            <h1 className="font-heading text-2xl md:text-4xl leading-tight" style={{ color: "var(--axis-white)" }}>
              {post.title}
            </h1>

            {post.excerpt && (
              <p className="text-base leading-relaxed pl-4 italic"
                style={{ color: "var(--axis-gray)", borderLeft: "3px solid var(--axis-orange)" }}>
                {post.excerpt}
              </p>
            )}

            <hr style={{ borderColor: "rgba(74,74,74,0.3)" }} />

            {post.content ? (
              <div className="prose prose-invert max-w-none prose-p:text-[var(--axis-silver)] prose-li:text-[var(--axis-silver)] prose-a:text-[var(--axis-bronze)] prose-a:no-underline hover:prose-a:underline prose-headings:text-[var(--axis-white)] prose-strong:text-[var(--axis-white)] prose-blockquote:border-l-[var(--axis-bronze)] prose-img:rounded-xl prose-th:text-[var(--axis-white)] prose-hr:border-white/10">
                <ReactMarkdown remarkPlugins={[remarkGfm]}>{post.content}</ReactMarkdown>
              </div>
            ) : (
              <p className="text-sm italic" style={{ color: "var(--axis-gray)" }}>
                {t("blog.noContent", "Содержимое статьи недоступно")}
              </p>
            )}

            {/* CTA */}
            <div className="mt-2 p-6 rounded-2xl"
              style={{ background: "rgba(182,119,73,0.08)", border: "1px solid rgba(182,119,73,0.25)" }}>
              <h3 className="text-lg font-bold mb-1" style={{ color: "var(--axis-white)" }}>
                Готовы выбрать автомобиль?
              </h3>
              <p className="text-sm mb-4" style={{ color: "var(--axis-gray)" }}>
                Более 10 000 автомобилей из Кореи в каталоге. Бесплатная консультация по подбору и таможне.
              </p>
              <div className="flex flex-col sm:flex-row gap-3">
                {!isCatalogBlocked && (
                  <Link href={`/${lang}/catalog`}
                    className="flex-1 text-center px-5 py-3 font-semibold rounded-xl text-white bg-[var(--axis-bronze-deep)] bg-[image:var(--axis-bronze-fill)] transition hover:brightness-115 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgba(182,119,73,0.6)]">
                    Смотреть каталог
                  </Link>
                )}
                <Link href={`/${lang}/calculator`}
                  className={`flex-1 text-center px-5 py-3 font-semibold rounded-xl transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgba(182,119,73,0.6)] ${isCatalogBlocked
                    ? "text-white bg-[var(--axis-bronze-deep)] bg-[image:var(--axis-bronze-fill)] hover:brightness-115"
                    : "border border-[var(--axis-bronze)] text-[var(--axis-bronze)] hover:bg-[var(--axis-bronze)]/10"}`}>
                  Рассчитать растаможку
                </Link>
                <button
                  onClick={() => setCtaOpen((v) => !v)}
                  type="button"
                  aria-expanded={ctaOpen}
                  className="flex-1 flex items-center justify-center gap-2 px-5 py-3 font-semibold rounded-xl border border-[var(--axis-bronze)] text-[var(--axis-bronze)] transition hover:bg-[var(--axis-bronze)]/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgba(182,119,73,0.6)]">
                  Получить консультацию
                  {ctaOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                </button>
              </div>
              {ctaOpen && (
                <div className="mt-4 rounded-xl p-4 sm:p-5 bg-[var(--axis-graphite)] border border-white/[0.06]">
                  <CarRequestForm source="blog" />
                </div>
              )}
            </div>

            {/* Tags */}
            {post.tags && post.tags.length > 0 && (
              <div className="pt-4 border-t" style={{ borderColor: "rgba(74,74,74,0.2)" }}>
                <div className="flex flex-wrap items-center gap-2">
                  <Tag className="w-4 h-4" style={{ color: "var(--axis-gray)" }} />
                  {post.tags.map((tag) => (
                    <Link key={tag} href={`/${lang}/blog/tag/${encodeURIComponent(tag)}`}
                      className="text-xs px-2.5 py-1 rounded-full bg-[var(--axis-bronze)]/[0.08] text-[var(--axis-gray)] transition-colors hover:bg-[var(--axis-bronze)]/20 hover:text-[var(--axis-bronze)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgba(182,119,73,0.6)]">
                      #{tag}
                    </Link>
                  ))}
                </div>
              </div>
            )}
          </div>
        </article>

        <div className="mt-8 text-center">
          <button type="button" onClick={() => router.back()}
            className="inline-flex items-center gap-2 px-6 py-3 rounded-xl font-medium text-white bg-[var(--axis-bronze-deep)] bg-[image:var(--axis-bronze-fill)] transition hover:brightness-115 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgba(182,119,73,0.6)]">
            <ArrowLeft className="w-4 h-4" />
            {t("blog.backToBlog")}
          </button>
        </div>
      </div>
    </main>
  );
}
