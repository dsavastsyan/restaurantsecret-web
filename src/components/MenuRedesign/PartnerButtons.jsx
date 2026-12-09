import { useEffect, useMemo } from 'react';
import { analytics } from '@/services/analytics';
import { partnerButtons, partnerEventProps } from '@/lib/partnerLinks.js';

const ICON_PROPS = {
  width: 16,
  height: 16,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.8,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
  'aria-hidden': true,
};

function PartnerIcon({ kind }) {
  if (kind === 'booking') {
    return (
      <svg {...ICON_PROPS}>
        <rect x="4" y="5" width="16" height="15" rx="3" />
        <path d="M8 3v4M16 3v4M4 10h16" />
      </svg>
    );
  }
  return (
    <svg {...ICON_PROPS}>
      <path d="M5 8h14l-1 12H6L5 8Z" />
      <path d="M9 8V6.5a3 3 0 0 1 6 0V8" />
    </svg>
  );
}

export default function PartnerButtons({ links, slug }) {
  const buttons = useMemo(() => partnerButtons(links), [links]);

  // Кнопки стоят в шапке, поэтому появление на странице считаем показом.
  useEffect(() => {
    buttons.forEach((button) => {
      analytics.track('partner_button_shown', partnerEventProps(slug, button));
    });
  }, [buttons, slug]);

  if (!buttons.length) return null;

  const trackClick = (button) => {
    analytics.track('partner_button_click', partnerEventProps(slug, button));
  };

  return (
    <div className="rsm2-partner">
      {buttons.map((button) => (
        <div className="rsm2-partner__item" key={button.kind}>
          <a
            className={`rsm2-partner__button rsm2-partner__button--${button.kind}`}
            href={button.url}
            target="_blank"
            rel="sponsored nofollow noopener"
            onClick={() => trackClick(button)}
            onAuxClick={(event) => { if (event.button === 1) trackClick(button); }}
          >
            <PartnerIcon kind={button.kind} />
            <span>{button.label}</span>
          </a>
          <span className="rsm2-partner__ad">
            <b className="rsm2-partner__ad-tag">Реклама</b>
            <span>{button.advertiser} · erid: {button.erid}</span>
          </span>
        </div>
      ))}
    </div>
  );
}
