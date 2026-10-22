# Brand Color Extraction from a Website

Extract CSS custom properties (brand colors) from a company's website in one pass.

## Recipe

```bash
U=https://www.<company>.com
# 1. Fetch homepage
curl -sL "$U" -o /tmp/home.html

# 2. Collect all linked CSS files
for c in $(grep -oE 'href="[^"]+\.css' /tmp/home.html | sed 's/href="//'); do
  [[ $c == /* ]] && c="$U$c"
  curl -sL "$c"
done > /tmp/all.css

# 3. Follow one level of @import
for i in $(grep -oE "@import url\('[^']+'\)" /tmp/all.css | sed -E "s/@import url\('\.?//;s/'\)//"); do
  curl -sL "$U/styles$i"
done >> /tmp/all.css

# 4. Extract brand color variables
grep -oiE -- '--(brand|primary|accent|color-[a-z]+)[a-z0-9-]*:\s*#[0-9a-f]{3,8}' /tmp/all.css | sort -u | head -20
```

## Logo

The logo SVG is usually inline in the homepage `<header>` or `<nav>`. Search `/tmp/home.html` for `<svg` or `logo` image tags. If found inline, extract it. If it's an image URL, download it.

If neither colors nor logo are found, fall back to Snowflake blue `#29B5E8` and a text badge.

## Notes

- This recipe uses `web_fetch` / `curl` only — no browser or web search needed.
- Some sites load CSS from a CDN with a different domain; the recipe handles relative paths but may miss absolute CDN URLs. If the grep returns nothing, check the homepage HTML for `<link>` tags with full URLs and fetch those.
- Write the extracted colors and logo path to `## Branding` in the demo spec.
