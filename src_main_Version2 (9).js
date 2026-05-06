// Multimodal Dataset Collector - extracts images with alt text and surrounding context.
// Uses CheerioCrawler (fast, HTTP-based). Does NOT execute page JS.

import { Actor } from 'apify';
import { CheerioCrawler, Dataset, KeyValueStore } from 'crawlee';

// Initialize Actor
await Actor.init();

// Load input
const {
    startUrls = ['https://example.com'],
    maxRequestsPerCrawl = 200,
    downloadImages = false,
    minImageWidth = 0,
    allowedMimeTypes = ['image/jpeg', 'image/png', 'image/webp'],
    includeSubpages = true
} = (await Actor.getInput()) ?? {};

// Create proxy configuration (recommended on Apify)
const proxyConfiguration = await Actor.createProxyConfiguration();

// Optionally open Key-Value store for images
let kvStore = null;
if (downloadImages) {
    kvStore = await KeyValueStore.open();
}

const crawler = new CheerioCrawler({
    proxyConfiguration,
    maxRequestsPerCrawl,
    async requestHandler({ request, $, enqueueLinks, log }) {
        const pageUrl = request.loadedUrl;
        log.info(`Processing ${pageUrl}`);

        try {
            // Find images on the page
            const imgs = $('img');
            log.info(`Found ${imgs.length} <img> tags on page`, { url: pageUrl });

            imgs.each(async (i, el) => {
                try {
                    const $el = $(el);
                    // Resolve src (prefer src, then data-src, then srcset first URL)
                    let src = $el.attr('src') || $el.attr('data-src') || $el.attr('data-original') || '';
                    if (!src && $el.attr('srcset')) {
                        const srcset = $el.attr('srcset').split(',').map(s => s.trim());
                        if (srcset.length) {
                            src = srcset[0].split(' ')[0];
                        }
                    }
                    if (!src) return;

                    const imageUrl = new URL(src, pageUrl).href;
                    const altText = ($el.attr('alt') || '').trim();
                    const titleText = ($el.attr('title') || '').trim();
                    const width = parseInt($el.attr('width')) || null;
                    const height = parseInt($el.attr('height')) || null;

                    // Surrounding context: nearest paragraph, figcaption or surrounding text
                    let contextText = '';
                    const figcaption = $el.closest('figure').find('figcaption').first().text().trim();
                    if (figcaption) contextText = figcaption;
                    if (!contextText) {
                        const paragraph = $el.closest('p').text().trim();
                        if (paragraph) contextText = paragraph;
                    }
                    if (!contextText) {
                        contextText = $el.parent().text().replace(/\s+/g, ' ').trim();
                    }
                    // Fallback to page title
                    if (!contextText) contextText = $('h1').first().text().trim() || $('title').text().trim();

                    // Skip small images if width attribute present and below threshold
                    if (width && width < minImageWidth) {
                        return;
                    }

                    // Optionally download image bytes and save to Key-Value store
                    let filename = null;
                    let mimeType = null;
                    if (downloadImages && kvStore) {
                        try {
                            const res = await fetch(imageUrl, { redirect: 'follow' });
                            if (!res.ok) {
                                log.warning('Failed to download image', { url: imageUrl, status: res.status });
                            } else {
                                mimeType = res.headers.get('content-type') || null;
                                // Respect allowedMimeTypes if provided
                                if (allowedMimeTypes && allowedMimeTypes.length > 0 && mimeType) {
                                    const ok = allowedMimeTypes.some(t => mimeType.startsWith(t));
                                    if (!ok) {
                                        log.info('Skipping image due to MIME type', { imageUrl, mimeType });
                                    } else {
                                        const arrayBuffer = await res.arrayBuffer();
                                        const buffer = Buffer.from(arrayBuffer);
                                        // Sanitize filename/key
                                        const key = `images/${encodeURIComponent(new URL(imageUrl).hostname)}_${encodeURIComponent(
                                            imageUrl
                                        )}`;
                                        filename = key;
                                        await kvStore.setValue(key, buffer, { contentType: mimeType });
                                    }
                                } else if (!mimeType || allowedMimeTypes.length === 0) {
                                    const arrayBuffer = await res.arrayBuffer();
                                    const buffer = Buffer.from(arrayBuffer);
                                    const key = `images/${encodeURIComponent(new URL(imageUrl).hostname)}_${encodeURIComponent(
                                        imageUrl
                                    )}`;
                                    filename = key;
                                    await kvStore.setValue(key, buffer, { contentType: mimeType || 'application/octet-stream' });
                                }
                            }
                        } catch (err) {
                            log.warning('Error while downloading image', { imageUrl, error: err.message });
                        }
                    }

                    // Save metadata to Dataset
                    await Dataset.pushData({
                        imageUrl,
                        altText: altText || titleText || '',
                        contextText: contextText || '',
                        pageUrl,
                        filename,
                        mimeType,
                        width,
                        height,
                        timestamp: new Date().toISOString()
                    });
                } catch (innerErr) {
                    log.warning('Error processing image element', { error: innerErr.message });
                }
            });

            // Optionally enqueue subpages (site-limited)
            if (includeSubpages) {
                await enqueueLinks({
                    globs: [
                        new URL(request.loadedUrl).origin + '/**'
                    ],
                    transformRequestFunction: (req) => ({ ...req, userData: { fromPage: pageUrl } })
                });
            }
        } catch (err) {
            log.warning('Error processing page', { url: pageUrl, error: err.message });
        }
    }
});

await crawler.run(startUrls);
console.log('Actor finished - multimodal dataset ready.');
await Actor.exit();