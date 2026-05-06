# Multimodal Dataset Collector

Extracts images paired with their alt-text and surrounding context for vision-language model training.

## Features

- Collect image URLs, alt text, captions/figcaptions, and surrounding paragraph text.
- Optionally download image bytes into Key-Value store for dataset packaging.
- Configurable crawl depth, allowed MIME types, and minimum image width.
- Outputs structured dataset ready for labeling or model training.

## Installation

1. Create project folder and paste files (see .actor/ and src/).
2. Install dependencies:
```bash
npm install
```

## Usage

Run locally:
```bash
apify run
```

Input example (storage/key_value_stores/default/INPUT.json):
```json
{
  "startUrls": [{ "url": "https://example.com" }],
  "maxRequestsPerCrawl": 200,
  "downloadImages": false,
  "minImageWidth": 0,
  "allowedMimeTypes": ["image/jpeg","image/png","image/webp"],
  "includeSubpages": true
}
```

To download images set `downloadImages` to true (may use significant storage).

## Deploy

Authenticate and push:
```bash
apify login
apify push
```

## Output format

Dataset items:
```json
{
  "imageUrl": "https://example.com/image.jpg",
  "altText": "An example image",
  "contextText": "Paragraph text surrounding the image",
  "pageUrl": "https://example.com/article",
  "filename": "images/example.com_https%3A%2F%2Fexample.com%2Fimage.jpg",
  "mimeType": "image/jpeg",
  "width": 800,
  "height": 600,
  "timestamp": "2026-05-06T12:34:56Z"
}
```

## Legal & Ethical

- Respect robots.txt and site Terms of Service.
- Only collect publicly available images and metadata.
- Avoid scraping copyrighted images for redistribution without permission.

## License

ISC