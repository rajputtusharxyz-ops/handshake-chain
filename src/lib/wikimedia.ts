export interface WikimediaImageMeta {
  imageUrl: string;
  imageAuthor: string;
  imageLicense: string;
  imageSourcePage: string;
  description?: string;
}

const USER_AGENT =
  "HandshakeChain/1.0 (https://github.com/handshake-chain; educational-puzzle-app)";

function stripHtml(html: string | undefined): string {
  if (!html) return "";
  return html
    .replace(/<[^>]*>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#039;|&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Fetches an authenticated Wikimedia Commons / Wikipedia portrait and its
 * attribution metadata (author, license, Commons description page) via official MediaWiki APIs.
 */
export async function fetchWikimediaPortrait(
  personQuery: string
): Promise<WikimediaImageMeta | null> {
  try {
    // 1. Resolve exact Wikipedia page title via opensearch/search if needed
    const searchUrl = new URL("https://en.wikipedia.org/w/api.php");
    searchUrl.searchParams.set("action", "query");
    searchUrl.searchParams.set("list", "search");
    searchUrl.searchParams.set("srsearch", personQuery);
    searchUrl.searchParams.set("srlimit", "1");
    searchUrl.searchParams.set("format", "json");

    const searchRes = await fetch(searchUrl.toString(), {
      headers: { "User-Agent": USER_AGENT },
    });
    if (!searchRes.ok) return null;
    const searchData = (await searchRes.json()) as {
      query?: { search?: Array<{ title: string }> };
    };
    const topTitle = searchData.query?.search?.[0]?.title;
    if (!topTitle) return null;

    // Ensure the top Wikipedia hit actually relates to the requested person
    const normQuery = personQuery.toLowerCase().replace(/[^a-z0-9]/g, "");
    const normTitle = topTitle.toLowerCase().replace(/[^a-z0-9]/g, "");
    const queryWords = personQuery.toLowerCase().split(/\s+/).filter(Boolean);
    const matchesAnyWord = queryWords.every((w) =>
      topTitle.toLowerCase().includes(w.replace(/[^a-z0-9]/g, ""))
    );
    if (!normTitle.includes(normQuery) && !matchesAnyWord) {
      return null;
    }
    const resolvedTitle = topTitle;

    // 2. Fetch pageimage filename and short description from Wikipedia
    const pageUrl = new URL("https://en.wikipedia.org/w/api.php");
    pageUrl.searchParams.set("action", "query");
    pageUrl.searchParams.set("titles", resolvedTitle);
    pageUrl.searchParams.set("redirects", "1");
    pageUrl.searchParams.set("prop", "pageimages|description");
    pageUrl.searchParams.set("piprop", "name|thumbnail");
    pageUrl.searchParams.set("pithumbsize", "640");
    pageUrl.searchParams.set("format", "json");

    const pageRes = await fetch(pageUrl.toString(), {
      headers: { "User-Agent": USER_AGENT },
    });
    if (!pageRes.ok) return null;
    const pageData = (await pageRes.json()) as {
      query?: {
        pages?: Record<
          string,
          {
            pageimage?: string;
            description?: string;
            thumbnail?: { source?: string };
          }
        >;
      };
    };

    const pages = pageData.query?.pages;
    if (!pages) return null;
    const page = Object.values(pages)[0];
    if (!page?.pageimage) return null;

    const fileTitle = `File:${page.pageimage}`;

    // 3. Query imageinfo + extmetadata from Wikimedia Commons (falling back to en.wikipedia)
    for (const host of ["commons.wikimedia.org", "en.wikipedia.org"]) {
      const infoUrl = new URL(`https://${host}/w/api.php`);
      infoUrl.searchParams.set("action", "query");
      infoUrl.searchParams.set("titles", fileTitle);
      infoUrl.searchParams.set("prop", "imageinfo");
      infoUrl.searchParams.set("iiprop", "url|extmetadata");
      infoUrl.searchParams.set("iiurlwidth", "640");
      infoUrl.searchParams.set("format", "json");

      const infoRes = await fetch(infoUrl.toString(), {
        headers: { "User-Agent": USER_AGENT },
      });
      if (!infoRes.ok) continue;

      const infoData = (await infoRes.json()) as {
        query?: {
          pages?: Record<
            string,
            {
              missing?: string;
              imageinfo?: Array<{
                url?: string;
                thumburl?: string;
                descriptionurl?: string;
                extmetadata?: {
                  Artist?: { value?: string };
                  Credit?: { value?: string };
                  LicenseShortName?: { value?: string };
                  UsageTerms?: { value?: string };
                };
              }>;
            }
          >;
        };
      };

      const filePages = infoData.query?.pages;
      if (!filePages) continue;
      const filePage = Object.values(filePages)[0];
      const info = filePage?.imageinfo?.[0];
      if (!info) continue;

      const imageUrl = info.thumburl || info.url || page.thumbnail?.source;
      if (!imageUrl) continue;

      const meta = info.extmetadata ?? {};
      const rawAuthor =
        stripHtml(meta.Artist?.value) ||
        stripHtml(meta.Credit?.value) ||
        "Wikimedia Commons contributor";
      const imageAuthor =
        rawAuthor.length > 120 ? `${rawAuthor.slice(0, 117)}...` : rawAuthor;

      const imageLicense =
        stripHtml(meta.LicenseShortName?.value) ||
        stripHtml(meta.UsageTerms?.value) ||
        "Wikimedia Commons License";

      const imageSourcePage =
        info.descriptionurl ||
        `https://commons.wikimedia.org/wiki/${encodeURIComponent(fileTitle)}`;

      return {
        imageUrl,
        imageAuthor,
        imageLicense,
        imageSourcePage,
        description: page.description,
      };
    }

    return null;
  } catch {
    return null;
  }
}
