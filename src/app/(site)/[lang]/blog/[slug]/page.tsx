import type { Metadata } from "next";
import Script from "next/script";
import { notFound } from "next/navigation";
import { createServerClient } from "@/lib/supabase";
import BlogPostClient from "@/app/(root)/blog/[slug]/BlogPostClient";
import { BlogPost } from "@/types/blog";
import { makeAlternates } from "@/lib/seo";
import { LANGS } from "@/lib/lang";
import { SITE_URL } from "@/lib/site";
import { blogIndexableLangs, blogShownLang } from "@/lib/blogLangs";

export const revalidate = 3600;


export async function generateStaticParams() {
  try {
    const supabase = createServerClient();
    const { data } = await supabase
      .from("blog_posts")
      .select("slug")
      .eq("published", true);

    if (!data) return [];

    return data.flatMap(({ slug }) =>
      LANGS.map((lang) => ({ lang, slug }))
    );
  } catch {
    return [];
  }
}

interface PageProps {
  params: Promise<{ lang: string; slug: string }>;
}

// ⚠️ «Поста нет» ≠ «база не ответила» (инвариант CLAUDE.md). Первое — настоящий
// 404 (иначе заглушка клиента отдаёт 200 и поисковик копит мягкие 404), второе —
// прежний фолбэк: страница рендерится без поста, клиент догружает его сам.
type PostLookup =
  | { state: "found"; post: BlogPost; indexableLangs: string[]; shownLang: string }
  | { state: "missing" }
  | { state: "failed" };

async function fetchPost(slug: string, lang: string): Promise<PostLookup> {
  try {
    const supabase = createServerClient();
    const { data, error } = await supabase
      .from("blog_posts")
      .select("*")
      .eq("slug", slug)
      .eq("published", true)
      .maybeSingle();
    if (error) {
      console.error(`[blog] не удалось прочитать пост ${slug}:`, error.message);
      return { state: "failed" };
    }
    if (!data) return { state: "missing" };
    const post: BlogPost = {
      id: data.id,
      slug: data.slug,
      category: data.category,
      source: data.source,
      published_at: data.published_at,
      cover_url: data.cover_url,
      tags: data.tags,
      // Фолбэк: запрошенный язык → английский → русский (ka/ar без контента → en).
      title: data[`title_${lang}`] || data.title_en || data.title_ru || "",
      excerpt: data[`excerpt_${lang}`] || data.excerpt_en || data.excerpt_ru || "",
      content: data[`content_${lang}`] || data.content_en || data.content_ru || "",
    };
    return {
      state: "found",
      post,
      indexableLangs: blogIndexableLangs(data),
      shownLang: blogShownLang(data, lang),
    };
  } catch (e) {
    console.error(`[blog] не удалось прочитать пост ${slug}:`, e);
    return { state: "failed" };
  }
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { lang, slug } = await params;
  const lookup = await fetchPost(slug, lang);

  if (lookup.state !== "found") {
    return { title: "Post not found", robots: { index: false, follow: false } };
  }
  const { post, indexableLangs, shownLang } = lookup;

  // Индексируем ru и en, и только там, где у статьи есть СВОЙ текст
  // (src/lib/blogLangs.ts). Версия без перевода показывает чужой текст: noindex и
  // canonical на версию, чей текст показан; hreflang — только реальные переводы.
  const isIndexable = indexableLangs.includes(lang);
  const selfUrl = `${SITE_URL}/${lang}/blog/${slug}`;
  const alternates = makeAlternates(lang, `/blog/${slug}`, { langs: indexableLangs });
  if (!isIndexable) {
    alternates.canonical = `${SITE_URL}/${shownLang}/blog/${slug}`;
  }

  return {
    title: `${post.title}`,
    description: post.excerpt || post.title,
    robots: isIndexable ? undefined : { index: false, follow: true },
    openGraph: {
      title: post.title,
      description: post.excerpt || post.title,
      url: selfUrl,
      // Обложка перекрывает файловую конвенцию — это и нужно. Без обложки
      // images остаётся undefined, и картинку даёт blog/opengraph-image.tsx.
      images: post.cover_url ? [{ url: post.cover_url, alt: post.title }] : undefined,
      type: "article",
      publishedTime: post.published_at,
      siteName: "K-Axis",
    },
    twitter: {
      card: "summary_large_image",
      title: post.title,
      description: post.excerpt || post.title,
      images: post.cover_url ? [post.cover_url] : undefined,
    },
    alternates,
  };
}

const BLOG_LABEL: Record<string, string> = {
  ru: "Блог", en: "Blog", ko: "블로그", ka: "ბლოგი", ar: "المدونة",
};

export default async function BlogPostPage({ params }: PageProps) {
  const { lang, slug } = await params;
  const lookup = await fetchPost(slug, lang);
  if (lookup.state === "missing") notFound();
  const post = lookup.state === "found" ? lookup.post : null;

  const breadcrumbSchema = post ? {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "K-Axis", item: `${SITE_URL}/${lang}/` },
      { "@type": "ListItem", position: 2, name: BLOG_LABEL[lang] || "Blog", item: `${SITE_URL}/${lang}/blog` },
      { "@type": "ListItem", position: 3, name: post.title, item: `${SITE_URL}/${lang}/blog/${slug}` },
    ],
  } : null;

  const jsonLd = post ? {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: post.title,
    image: post.cover_url || `${SITE_URL}/${lang}/blog/opengraph-image`,
    datePublished: post.published_at,
    dateModified: post.published_at,
    author: { "@type": "Organization", name: "K-Axis", url: `${SITE_URL}/` },
    publisher: {
      "@type": "Organization",
      name: "K-Axis",
      logo: { "@type": "ImageObject", url: `${SITE_URL}/favicon_io/android-chrome-192x192.png` },
    },
    description: post.excerpt || post.title,
    mainEntityOfPage: { "@type": "WebPage", "@id": `${SITE_URL}/${lang}/blog/${slug}` },
  } : null;

  return (
    <>
      {breadcrumbSchema && (
        <Script
          id="breadcrumb-jsonld"
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbSchema) }}
        />
      )}
      {jsonLd && (
        <Script
          id="article-jsonld"
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
        />
      )}
      <BlogPostClient initialPost={post} />
    </>
  );
}
