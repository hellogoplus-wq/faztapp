// English translation of the client Terms of Service & Privacy Policy (src/lib/legal.ts).
// The Indonesian version prevails if there is any difference in meaning.
import type { TermsSection } from "./partner-terms";
import { CONTACT_EMAIL } from "./legal";

export const CLIENT_TERMS_SUMMARY_EN = [
  "Your deposit locks your session. Deposits are non-refundable if you cancel.",
  "You can reschedule once per booking (requested before the session, subject to availability).",
  "Session time is counted from the start time you booked. Arriving late shortens your session.",
  "Your edited photo gallery is ready on an online link the next day (about 24 hours after the session). Full-resolution downloads are available once fully paid.",
  "Photos are for personal use. Fazt only shows your photos in its portfolio/promotions with your permission.",
];

export const CLIENT_TERMS_EN: TermsSection[] = [
  {
    title: "1. About the service",
    items: [
      "Fazt Photo (“Fazt”) provides photography services (graduation, family, couple, personal and more) booked through fazt.photo and carried out by Fazt partner photographers.",
      "By making a booking or creating an account, you (“Client”) agree to these Terms of Service and the Fazt Privacy Policy.",
    ],
  },
  {
    title: "2. Booking & payment",
    items: [
      "Package prices, add-ons, taxes (if any) and the total are shown on the booking page and invoice before you pay.",
      "Your slot is locked only after the deposit is received and confirmed. Until then, the slot may be taken by another client.",
      "Pay according to the instructions on the booking page. Online payments are confirmed automatically; for manual transfers, upload the proof on the booking page so our team can check it.",
      "For overseas destinations, prices are shown in USD and charged in Indonesian Rupiah at the exchange rate shown at booking.",
      "The remaining balance is due no later than 7 days before the session. For bookings made less than 7 days before the session, it is due before the session starts. The invoice and online payment link are sent automatically, unless agreed otherwise.",
      "Coupons, birthday discounts, referral codes and credits follow their own terms, cannot be exchanged for cash, and may be cancelled if misused.",
    ],
  },
  {
    title: "3. Rescheduling & cancellation by the Client",
    items: [
      "You may request one (1) reschedule per booking from the booking page before the session starts, with a reason. It applies once approved by our team, subject to availability.",
      "You may cancel a booking before the session from the booking page. Deposits are non-refundable because the photographer's time has been reserved for you.",
      "Payments above the deposit amount (if any) are refunded minus the deposit, unless the cancellation happens after the session has started.",
      "If the Client is late, the session time is reduced (see section 5). Extra time can be purchased if the photographer is available.",
    ],
  },
  {
    title: "4. Cancellation or changes by Fazt",
    items: [
      "If the photographer is unable to attend, Fazt will arrange a replacement photographer of the same standard.",
      "If a session cannot take place because of an issue on Fazt's side, the Client may choose a free reschedule or a full refund.",
      "For outdoor sessions, dangerous weather or force majeure (disasters, unrest, government restrictions) is a reason for a free reschedule agreed by both parties.",
    ],
  },
  {
    title: "5. During the session",
    items: [
      "Show the check-in QR code on your booking page to the photographer when the session starts.",
      "Session time is counted from the booked start time, not from check-in. If the Client is late, the system automatically records the check-in time and calculates the delay; the remaining session time is reduced and the session still ends at the start time + package duration (+ any extra time purchased).",
      "If the Client checks in early and the session starts right away, time is counted from check-in. If the delay is caused by the photographer, time is counted from check-in so the Client still gets the full duration.",
      "Entry fees, permits, location rental, and for overseas tours transport, tickets and meals (including the photographer's) are paid by the Client unless included in the package.",
      "The photographer may stop the session in case of harassment, violence or any situation that endangers safety.",
      "Additional payments go only through the Fazt system / admin. Do not pay the photographer directly.",
    ],
  },
  {
    title: "6. Photos & gallery",
    items: [
      "Photos edited in the Fazt colour style are delivered through an online gallery link, usually the next day (about 24 hours after the session; overseas destinations follow the delivery time shown on the city page). We will let you know if there is any delay.",
      "The number of photos follows the package. RAW files and unselected photos are not delivered unless included in the package / add-ons.",
      "Before the balance is paid, the gallery can be viewed as a watermarked preview. Full-resolution downloads (single photos or all) are available once the invoice is fully paid.",
      "The gallery is available through your account for at least 12 months. Please download your photos as a personal backup.",
      "Reasonable edit adjustment requests can be sent via WhatsApp within 7 days after the gallery is published.",
    ],
  },
  {
    title: "7. Photo usage rights",
    items: [
      "Clients may use, print and share their photos for personal, non-commercial purposes. Commercial use (ads, products, endorsements) requires written permission from Fazt.",
      "When sharing on social media, we'd love it if you tag @fazt.photo (optional).",
      "Fazt only shows Client photos in its portfolio, website, social media or ads with the Client's permission. Permission can be withdrawn at any time and the photos will be removed from Fazt channels within a reasonable time.",
    ],
  },
  {
    title: "8. Account & security",
    items: [
      "Clients are responsible for keeping their account password confidential. Use Forgot password (OTP code) if you forget it.",
      "Details provided when booking must be accurate and reachable (active WhatsApp number & email).",
      "Clients may request account deletion at any time (see the Privacy Policy).",
    ],
  },
  {
    title: "9. Reviews",
    items: [
      "Reviews must be honest and polite. Fazt may hide reviews containing hate speech, discrimination, other people's personal data, or third-party promotion.",
      "Reviews shown on the website only display the Client's first name / initials.",
    ],
  },
  {
    title: "10. Limitation of liability",
    items: [
      "Fazt's liability for a booking is limited to the amount the Client has paid for that booking.",
      "Fazt is not responsible for loss of or damage to the Client's personal belongings during the session.",
      "If a technical failure prevents photos from being delivered, Fazt will offer a free re-shoot or a refund.",
    ],
  },
  {
    title: "11. Changes & governing law",
    items: [
      "Fazt may update these Terms. The version in force when the booking was made applies.",
      "These Terms are governed by the laws of the Republic of Indonesia. Disputes are settled amicably first; failing that, through the Manado District Court, without limiting the Client's consumer rights under Law No. 8 of 1999 on Consumer Protection.",
      `Questions or complaints: WhatsApp admin on the city page, or email ${CONTACT_EMAIL}.`,
    ],
  },
];

export const PRIVACY_SUMMARY_EN = [
  "We only collect the data needed for bookings, photo sessions, payments and galleries.",
  "We do not sell your personal data.",
  "Advertising & analytics pixels are only active if you accept cookies.",
  "You can ask for a copy, correction or deletion of your data at any time.",
];

export const PRIVACY_EN: TermsSection[] = [
  {
    title: "1. Who we are",
    items: [
      "This policy explains how Fazt Photo (“Fazt”, “we”) processes the personal data of website visitors, clients and prospective partners, in line with Indonesian Law No. 27 of 2022 on Personal Data Protection (PDP Law).",
      `Data protection contact: ${CONTACT_EMAIL}.`,
    ],
  },
  {
    title: "2. Data we collect",
    items: [
      "Identity & contact: name, WhatsApp number, email, date of birth (optional, for birthday greetings & coupons), profile photo (optional).",
      "Booking data: city, package, add-ons, date & time, session location, notes, reschedule / cancellation history, reviews, and preferred language.",
      "Payment data: amount, payment method, sender's bank, account name & number, and transfer proof images. We do not store card data or PINs; online payments are processed by our payment partner.",
      "Photos from the session and their supporting files.",
      "Technical data: IP address, device & browser type, pages visited, traffic source (e.g. ad / UTM codes), and cookies.",
      "Location: only used on your device to show the nearest city when you tap “Nearest city”; we do not store your GPS coordinates.",
    ],
  },
  {
    title: "3. How we use data",
    items: [
      "Processing bookings, scheduling photographers, session check-in, creating & delivering galleries (basis: performance of contract).",
      "Verifying payments, issuing invoices and meeting financial & tax record-keeping obligations (basis: legal obligation).",
      "Sending important notifications: booking confirmation, payments, schedule changes, gallery ready, OTP codes — in the language you used.",
      "Loyalty programme (review, birthday and referral coupons) and, if you agree, promotional news.",
      "Measuring & improving ads and the website through pixels / analytics, only after you accept cookies (basis: consent).",
      "Preventing fraud and misuse, and keeping our systems secure (basis: legitimate interest).",
    ],
  },
  {
    title: "4. Who we share data with",
    items: [
      "Fazt partner photographers & editors: only the data needed for the session (name, WhatsApp number, schedule, location), bound by confidentiality.",
      "Service providers processing data on our behalf: servers & database, cloud photo storage (e.g. Cloudflare R2), email delivery (e.g. Brevo), payment gateway, and Google / Meta / TikTok for ad measurement if you accept cookies.",
      "Authorities when required by law.",
      "We never sell or rent your personal data to anyone.",
      "Some providers may store data outside Indonesia; we choose providers with equal or higher data protection standards.",
    ],
  },
  {
    title: "5. Security",
    items: [
      "All website connections use HTTPS. Passwords are stored hashed; OTP codes are short-lived and stored hashed.",
      "Team access is limited by role and city; every important change is recorded in an audit log.",
      "Gallery links are private. Do not share your gallery link if you don't want others to see your photos.",
      "If a personal data breach affects you, we will notify you within 3 x 24 hours as required by the PDP Law.",
    ],
  },
  {
    title: "6. How long we keep data",
    items: [
      "Account data: while the account is active, or until you request deletion.",
      "Photo galleries: at least 12 months after publication, then they may be archived or deleted.",
      "Transaction records & payment proofs: up to 10 years for bookkeeping and tax obligations; after account deletion, these records are kept without identity.",
      "Data of unsuccessful photographer applicants: up to 12 months, then deleted.",
    ],
  },
  {
    title: "7. Your rights",
    items: [
      "Request access to and a copy of your personal data.",
      "Correct inaccurate data (some of it directly on your Account page).",
      "Request deletion of your account & personal data. Paid bookings are kept without identity for financial purposes.",
      "Withdraw cookie / promotional consent at any time, and withdraw permission to use your photos in our portfolio.",
      `Send requests to ${CONTACT_EMAIL} or via WhatsApp admin; we respond within 3 x 24 hours and complete them in line with the PDP Law.`,
    ],
  },
  {
    title: "8. Cookies",
    items: [
      "Essential cookies: keep you signed in, secure, and remember basic preferences such as language. Always active.",
      "Analytics & advertising cookies (Meta Pixel, Google Analytics / Ads, TikTok Pixel): only active after you accept the cookie banner.",
      "You can delete cookies in your browser settings; the consent banner will appear again.",
    ],
  },
  {
    title: "9. Children",
    items: ["The service is intended for users aged 17 and over. Sessions involving children are booked and attended by a parent / guardian who gives consent."],
  },
  {
    title: "10. Changes to this policy",
    items: ["We may update this policy. Important changes will be announced on the website or by email. The version date is shown at the top of the page."],
  },
];
