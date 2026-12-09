import { useEffect, useMemo } from 'react';
import { analytics } from '@/services/analytics';
import { partnerButtons, partnerEventProps } from '@/lib/partnerLinks.js';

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
            {button.label}
          </a>
          <span className="rsm2-partner__ad">
            Реклама · {button.advertiser} · erid: {button.erid}
          </span>
        </div>
      ))}
    </div>
  );
}
