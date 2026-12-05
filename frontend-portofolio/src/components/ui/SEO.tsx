import { Helmet } from "react-helmet-async";
import { useProfile, roleOf } from "@/features/ascend/useAscendData";
import { useSiteCopy } from "@/features/siteCopy/useSiteCopy";
import { cardFor } from "@/utils/previewCard";

interface SEOProps {
  /** page title; omitted on the home page (the site title is used as is) */
  title?: string;
  description?: string;
  type?: string;
  /** absolute URL or site path; defaults to the page's generated card */
  image?: string;
  url?: string;
}

/**
 * Page metadata. The site title and default description come from the admin
 * (Site Text → SEO) or, when left empty there, from the profile's name and
 * role, so renaming yourself in the admin renames every tab too.
 */
export default function SEO({
  title,
  description,
  type = "website",
  image,
  url = window.location.origin +
    (window.location.pathname.replace(/\/+$/, "") || "/"),
}: SEOProps) {
  const { profile } = useProfile();
  const { t } = useSiteCopy();
  const name = profile?.full_name?.trim() || "";
  const role = roleOf(profile?.headline, name);
  const siteTitle =
    t("seo.title") || [name, role].filter(Boolean).join(" | ") || "Portfolio";
  const fullTitle = title ? `${title} | ${name || siteTitle}` : siteTitle;
  const desc = description || t("seo.description") || role;
  const siteName = name || siteTitle;
  const img = new URL(image || cardFor("/"), window.location.origin).href;

  return (
    <Helmet>
      {/* Standard metadata tags */}
      <title>{fullTitle}</title>
      {desc && <meta name="description" content={desc} />}
      <link rel="canonical" href={url} />

      {/* Facebook tags */}
      <meta property="og:type" content={type} />
      <meta property="og:title" content={fullTitle} />
      {desc && <meta property="og:description" content={desc} />}
      <meta property="og:url" content={url} />
      <meta property="og:image" content={img} />
      <meta property="og:site_name" content={siteName} />

      {/* Twitter tags */}
      <meta name="twitter:creator" content={siteName} />
      <meta name="twitter:card" content="summary_large_image" />
      <meta name="twitter:title" content={fullTitle} />
      {desc && <meta name="twitter:description" content={desc} />}
      <meta name="twitter:image" content={img} />
    </Helmet>
  );
}
