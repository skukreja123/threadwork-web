import { useLocation } from 'react-router-dom';

// The shop's WhatsApp number, digits only with the country code (e.g. 923001234567). No number, no button.
const NUMBER = (import.meta.env.VITE_WHATSAPP_NUMBER || '').replace(/\D/g, '');
const HELLO = 'Assalam o alaikum! I have a question about Naqsh.';

/** A "Chat on WhatsApp" button in the corner, on every page but the studio and the admin portal. */
export default function WhatsAppButton() {
  const { pathname } = useLocation();
  if (!NUMBER || pathname.startsWith('/design') || pathname.startsWith('/admin')) return null;
  return (
    <a
      className="wa-btn"
      href={`https://wa.me/${NUMBER}?text=${encodeURIComponent(HELLO)}`}
      target="_blank"
      rel="noopener noreferrer"
    >
      <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
        <path
          d="M12 3a9 9 0 0 0-7.8 13.5L3 21l4.6-1.2A9 9 0 1 0 12 3z"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinejoin="round"
        />
        <path
          d="M8.5 10.5h7M8.5 13.5h4.5"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
        />
      </svg>
      <span>Chat on WhatsApp</span>
    </a>
  );
}
