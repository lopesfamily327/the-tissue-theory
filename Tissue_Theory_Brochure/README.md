# The Tissue Theory — brochure website
Open index.html locally to preview. All pages and images are local; no backend, payments, trackers or client data collection. Studio image is an illustration, not a photo of the actual location. Existing approved circular logo is included.

## Before publishing
Confirm Stafford location, actual service area, authorization/licensure, services, prices, biography, contact information and booking URL. Edit the HTML files: remove or update all proposed/placeholder wording, including footer, meta descriptions, FAQ and reviews section. Add only actual reviews with consent, real business photos, and the actual business name/address/phone as appropriate. Do not expose a private address unless appropriate. Preview files deliberately use noindex until confirmed. LocalBusiness schema is deferred until verified address/business details exist; the launch helper adds Organization schema only. Add accurate LocalBusiness schema after confirmation if appropriate. Do not add fabricated ratings.

## Prepare publish folder
After editing and confirming the above, run Python 3 from this directory:
`python3 prepare_launch.py --url https://YOUR-CONFIRMED-DOMAIN --booking https://YOUR-BOOKING-URL --confirm`
Use the exact final GitHub Pages URL (including repository path if applicable) or custom domain. This generates canonical tags, sitemap.xml, robots.txt and indexable HTML in the sibling Tissue_Theory_Publish directory. Check all pages again. Do not publish the preview package as the final live site.

## GitHub Pages
Create a repository for the brochure only. Upload the CONTENTS of Tissue_Theory_Publish to the repository root (not the enclosing folder). Settings > Pages > Deploy from a branch > main > /(root). Configure the verified custom domain if desired, follow GitHub DNS instructions, enable HTTPS. Never upload the Practice Manager database or secrets. GitHub Pages has usage restrictions regarding online businesses and commercial transactions; verify suitability for this informational brochure, keep booking/payment on an external provider, and use alternative static hosting if required.

## Google visibility
1. Verify the final domain in Google Search Console and submit sitemap.xml. Request indexing of homepage and key service pages.
2. Create or claim an eligible Google Business Profile with actual business name, suitable primary category, verified address/service area, phone, website and hours. If clients are not received at the address, hide it according to Google's rules; only list genuine service areas.
3. Add authentic photos and ask clients for honest reviews without incentives or review gating. Respond without disclosing health information.
4. Maintain consistent business details across appropriate local directories and legitimate community links. Do not buy links or create fake location pages.
5. Check Search Console impressions, clicks, queries and indexing; measure Google Business Profile calls and bookings. Improve useful content based on real search data. Run PageSpeed Insights on the actual deployed URL.

References: https://developers.google.com/search/docs/fundamentals/seo-starter-guide ; https://support.google.com/business/answer/7091 ; https://developers.google.com/search/docs/appearance/structured-data/local-business ; https://search.google.com/search-console/ ; https://pagespeed.web.dev/
No ranking guarantee. Search visibility depends on competition, relevance, proximity, prominence, eligibility and time.
