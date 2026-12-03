import { useEffect } from 'react';

function setMeta(name, content) {
  if (!content) return;
  const attr = name.startsWith('og:') ? 'property' : 'name';
  let el = document.querySelector(`meta[${attr}="${name}"]`);
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attr, name);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

export default function Seo({ title, description, image }) {
  const full = title ? `${title} | Ngưu Quán` : 'Ngưu Quán - Hải sản tươi sống Đà Nẵng';

  useEffect(() => {
    document.title = full;
    setMeta('description', description);
    setMeta('og:title', full);
    setMeta('og:description', description);
    setMeta('og:type', 'website');
    if (image) setMeta('og:image', image);
  }, [full, description, image]);

  return null;
}
