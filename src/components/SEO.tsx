import React, { useEffect } from 'react';
import { useLocation } from 'react-router-dom';

interface FAQItem {
  question: string;
  answer: string;
}

interface SEOProps {
  title: string;
  description: string;
  keywords?: string;
  canonicalUrl?: string;
  ogImage?: string;
  ogType?: 'website' | 'article' | 'product';
  /** Keep a page out of search results (sign-in screens). */
  noIndex?: boolean;
  includeSoftwareSchema?: boolean;
  includeOrgSchema?: boolean;
  faqList?: FAQItem[];
}

const SEO: React.FC<SEOProps> = ({
  title,
  description,
  keywords = 'to-do app, task manager, reminder app, daily planner, recurring tasks, voice to-do, taskmate',
  canonicalUrl,
  ogImage = 'https://taskmateapp.site/og-image.png',
  ogType = 'website',
  noIndex = false,
  includeSoftwareSchema = false,
  includeOrgSchema = false,
  faqList = [],
}) => {
  const location = useLocation();
  const currentUrl = canonicalUrl || `https://taskmateapp.site${location.pathname}`;

  useEffect(() => {
    // 1. Title
    document.title = title;

    // Helper to update or create meta tags
    const setMetaTag = (name: string, content: string, isProperty = false) => {
      const attribute = isProperty ? 'property' : 'name';
      let element = document.head.querySelector(`meta[${attribute}="${name}"]`);
      if (!element) {
        element = document.createElement('meta');
        element.setAttribute(attribute, name);
        document.head.appendChild(element);
      }
      element.setAttribute('content', content);
    };

    // Helper to update or create link tags
    const setLinkTag = (rel: string, href: string) => {
      let element = document.head.querySelector(`link[rel="${rel}"]`);
      if (!element) {
        element = document.createElement('link');
        element.setAttribute('rel', rel);
        document.head.appendChild(element);
      }
      element.setAttribute('href', href);
    };

    // 2. Standard Meta Tags
    setMetaTag('description', description);
    setMetaTag('keywords', keywords);
    setMetaTag('author', 'TaskMate AI');
    setMetaTag('robots', noIndex ? 'noindex, follow' : 'index, follow');

    // 3. Canonical Link
    setLinkTag('canonical', currentUrl);

    // 4. Open Graph Tags
    setMetaTag('og:title', title, true);
    setMetaTag('og:description', description, true);
    setMetaTag('og:url', currentUrl, true);
    setMetaTag('og:image', ogImage, true);
    setMetaTag('og:type', ogType, true);
    setMetaTag('og:site_name', 'TaskMate AI', true);

    // 5. Twitter Meta Tags
    setMetaTag('twitter:card', 'summary_large_image');
    setMetaTag('twitter:title', title);
    setMetaTag('twitter:description', description);
    setMetaTag('twitter:image', ogImage);
    setMetaTag('twitter:site', '@TaskMateAI');

    // 6. Structured Data (JSON-LD Schemas)
    const schemas: any[] = [];

    // Organization Schema
    if (includeOrgSchema) {
      schemas.push({
        '@context': 'https://schema.org',
        '@type': 'Organization',
        '@id': 'https://taskmateapp.site/#organization',
        'name': 'TaskMate AI',
        'url': 'https://taskmateapp.site',
        'logo': 'https://taskmateapp.site/logo-512.png',
        'sameAs': [
          'https://twitter.com/TaskMateAI',
          'https://play.google.com/store/apps/details?id=com.ckfuturetech.taskmate'
        ],
        'description': 'TaskMate is a task, reminder and goal app for Android, Web and Windows.'
      });
    }

    // Software Application Schema
    if (includeSoftwareSchema) {
      schemas.push({
        '@context': 'https://schema.org',
        '@type': 'SoftwareApplication',
        '@id': 'https://taskmateapp.site/#software',
        'name': 'TaskMate AI',
        'applicationCategory': 'BusinessApplication',
        'operatingSystem': 'Android, Windows, Web',
        'downloadUrl': 'https://play.google.com/store/apps/details?id=com.ckfuturetech.taskmate',
        'offers': {
          '@type': 'Offer',
          'price': '0',
          'priceCurrency': 'USD'
        },
        'description': 'TaskMate turns what you type or say into tasks with reminders. Repeating tasks, notes, group tasks, focus timer and goals. Free on Android, Web and Windows.'
      });
    }

    // FAQ Schema
    if (faqList && faqList.length > 0) {
      schemas.push({
        '@context': 'https://schema.org',
        '@type': 'FAQPage',
        'mainEntity': faqList.map((faq) => ({
          '@type': 'Question',
          'name': faq.question,
          'acceptedAnswer': {
            '@type': 'Answer',
            'text': faq.answer
          }
        }))
      });
    }

    // Inject/update JSON-LD script
    let scriptElement = document.getElementById('taskmate-jsonld-seo') as HTMLScriptElement;
    if (scriptElement) {
      scriptElement.textContent = JSON.stringify(schemas);
    } else {
      scriptElement = document.createElement('script');
      scriptElement.id = 'taskmate-jsonld-seo';
      scriptElement.type = 'application/ld+json';
      scriptElement.textContent = JSON.stringify(schemas);
      document.head.appendChild(scriptElement);
    }

    // Cleanup logic if needed (optional)
    return () => {
      // Keep static SEO tags but could clean up script if page changes
    };
  }, [title, description, keywords, noIndex, currentUrl, ogImage, ogType, includeSoftwareSchema, includeOrgSchema, faqList]);

  return null;
};

export default SEO;
