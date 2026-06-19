import Mustache from 'mustache';
import { convert as htmlToText } from 'html-to-text';
import * as cheerio from 'cheerio';

/**
 * Renders a Mustache template with the given data.
 */
export function renderTemplate(template: string, data: Record<string, unknown>): string {
  return Mustache.render(template, data);
}

/**
 * Converts HTML body to plain text for email body_text field.
 */
export function htmlToPlainText(html: string): string {
  return htmlToText(html, {
    tables: true,
    selectors: [
      { selector: 'a', options: { hideLinkHrefIfSameAsText: true, ignoreHref: true } },
      { selector: 'img', format: 'skip' },
    ],
  });
}

/**
 * Adds click-tracking wrappers to all <a> links in the HTML body.
 * Links with track-click="false" are excluded.
 */
export function injectClickTracking(html: string): string {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const $ = cheerio.load(html, { decodeEntities: false } as any);

  $('a').each((_i, el) => {
    const a = $(el);
    if (a.attr('track-click') === 'false') return;
    const url = a.attr('href');
    if (url && url.startsWith('http') && !url.includes('(TrackClick)')) {
      a.attr('href', `(TrackClick)${encodeURIComponent(url)}`);
    }
  });

  return $.html();
}

/**
 * Builds the mobile preview snippet from body text (first 200 chars padded to 200).
 */
export function mobilePreview(bodyText: string): string {
  return (bodyText.substring(0, 200) + ' '.repeat(200)).slice(0, 200);
}
