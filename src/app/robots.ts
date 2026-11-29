import type { MetadataRoute } from "next";

const SITE_URL = "https://www.gdeck.org";

/** Crawl policy: public marketing + legal pages indexable; app internals
 *  and API stay out of the index. */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: ["/", "/privacy.html", "/terms.html"],
        disallow: [
          "/dashboard",
          "/leads",
          "/alerts",
          "/settings",
          "/onboarding",
          "/welcome",
          "/login",
          "/api/",
        ],
      },
    ],
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
