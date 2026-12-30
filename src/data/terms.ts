export type HeaderNavKey =
  | 'hero'
  | 'preview'
  | 'products'
  | 'terms'
  | 'contact';

export const STORE_CONTACT = {
  phoneDisplay: '01919191877',
  phoneIntl: '+8801919191877',
  phoneHref: 'tel:01919191877',
  whatsappDisplay: '01919191877',
  whatsappHref: 'https://wa.me/8801919191877',
  facebookHref: 'https://www.facebook.com/share/1AGDR1pDVf/',
  facebookLabel: 'facebook.com/share/1AGDR1pDVf',
  officialFacebookTermsHref: 'https://facebook.com/share/1Gk4F3Gpqc/',
  email: 'kenocontacts@gmail.com',
  emailHref: 'mailto:kenocontacts@gmail.com',
  website: 'https://www.kenostores.com',
  websiteLabel: 'kenostores.com',
  instagramHref: 'https://www.instagram.com/kenostores/',
  instagramLabel: '@kenostores',
  tiktokHref: 'https://www.tiktok.com/@kenostores/',
  tiktokLabel: '@kenostores',
  termsFileUrl: '/assets/aistudio/KenoStores_Terms_and_Conditions_d82ea074.txt',
};

export type TermsTopic = 'all' | 'orders' | 'delivery' | 'returns' | 'legal';

export interface TermsSectionItem {
  number: number;
  id: string;
  title: string;
  topic: Exclude<TermsTopic, 'all'>;
  intro?: string;
  bullets?: string[];
  outro?: string;
  isContactSection?: boolean;
}

export const TERMS_META = {
  title: 'KenoStores Terms and Conditions',
  business: 'KenoStores',
  website: 'https://www.kenostores.com',
  effectiveDate: '30 December 2026',
  notice: 'Please read these terms before placing an order.',
  preamble:
    'These Terms and Conditions explain the rules that apply when you browse, contact, or place an order with KenoStores. By placing an order through our website, WhatsApp, Facebook, or phone, you confirm that you have read and accepted these terms.',
};

export const TERMS_SECTIONS: TermsSectionItem[] = [
  {
    number: 1,
    id: 'section-1',
    title: 'About KenoStores',
    topic: 'orders',
    intro:
      'KenoStores is an online clothing and fashion store serving customers in Bangladesh. We offer clothing and fashion-related products through our available sales channels. These terms apply to orders and purchases made through:',
    bullets: [
      'The KenoStores website;',
      'WhatsApp;',
      'Facebook; and',
      'Phone calls.',
    ],
  },
  {
    number: 2,
    id: 'section-2',
    title: 'Customer Eligibility',
    topic: 'orders',
    bullets: [
      'Orders may be placed by adults aged 18 or older.',
      'By placing an order, you confirm that you are at least 18 years old and legally able to make the purchase.',
      'Customers must provide accurate and complete information needed to process and deliver an order.',
      'If someone places an order on behalf of another person, they must have that person’s authority and must ensure the recipient is aware of the order.',
    ],
  },
  {
    number: 3,
    id: 'section-3',
    title: 'Placing and Confirming an Order',
    topic: 'orders',
    bullets: [
      'Customers may submit orders through any of the sales channels listed in Section 1.',
      'Submitting an order request does not, by itself, mean that the order has been confirmed.',
      'An order is considered confirmed only after KenoStores has verified the order with the customer and received the required advance delivery fee.',
      'KenoStores may contact the customer to verify product selection, availability, price, delivery details, and other order information.',
      'Customers should review the product, quantity, price, phone number, and delivery address carefully before completing an order.',
      'KenoStores may contact a customer to correct an incorrect or incomplete phone number or delivery address. Processing may be delayed until the information is corrected.',
    ],
  },
  {
    number: 4,
    id: 'section-4',
    title: 'Prices and Product Availability',
    topic: 'orders',
    bullets: [
      'Product prices and availability are those communicated or displayed by KenoStores at the time the order is processed, subject to confirmation.',
      'An order may be declined or cancelled if a product is unavailable, a listing contains a genuine pricing or information error, or another valid business reason applies.',
      'If a product becomes unavailable after an order request is submitted, KenoStores will contact the customer where reasonably possible.',
      'KenoStores may correct listing errors and update product information when necessary.',
    ],
  },
  {
    number: 5,
    id: 'section-5',
    title: 'Payment Policy',
    topic: 'orders',
    bullets: [
      'KenoStores offers Cash on Delivery (COD) for the product payment.',
      'The delivery fee must always be paid in advance, before the order is dispatched.',
      'The remaining product amount is payable when the order is delivered, in accordance with the COD arrangement.',
      'An order is not confirmed until the customer has completed verification and paid the required advance delivery fee.',
      'Customers should use only the payment instructions provided through KenoStores’ official communication channels.',
      'Customers should retain proof of any advance delivery-fee payment until the order is completed.',
    ],
  },
  {
    number: 6,
    id: 'section-6',
    title: 'Delivery',
    topic: 'delivery',
    bullets: [
      'Estimated delivery inside Dhaka: 1–3 days.',
      'Estimated delivery outside Dhaka: 3–7 days.',
      'These are estimates, not guaranteed delivery deadlines. Actual delivery may vary because of location, courier operations, weather, public holidays, traffic, or other circumstances.',
      'Delivery charges may vary depending on the delivery location and applicable courier costs. The delivery fee will be communicated before dispatch.',
      'Orders are dispatched after the required advance delivery fee has been received and the order has been confirmed.',
      'Product inspection before paying the COD amount depends on the courier’s rules and facilities. KenoStores cannot guarantee that a courier will allow inspection before payment.',
      'Customers should ensure that someone is available at the delivery address to receive the parcel and pay the COD amount.',
    ],
  },
  {
    number: 7,
    id: 'section-7',
    title: 'Cancellation by the Customer',
    topic: 'returns',
    bullets: [
      'Customers may request cancellation at any time by contacting KenoStores through an available official communication channel.',
      'The advance delivery fee already paid is non-refundable when the customer cancels an order.',
      'Customers should contact KenoStores as soon as possible when they wish to cancel.',
      'A cancellation request does not automatically cancel an order until KenoStores acknowledges or processes the request.',
      'If an order has already been dispatched, the customer may still be responsible for delivery-related costs arising from the cancellation or refusal.',
    ],
  },
  {
    number: 8,
    id: 'section-8',
    title: 'Cancellation or Refusal by KenoStores',
    topic: 'returns',
    bullets: [
      'KenoStores may reject or cancel an order whenever there is a valid reason, including product unavailability, a pricing or listing error, inability to verify the order, suspected fraud, false information, or other reasonable business or operational concerns.',
      'Where reasonably possible, KenoStores will inform the customer of the cancellation and any next steps.',
      'If KenoStores cancels an order, the customer should contact KenoStores to clarify the handling of any advance delivery fee already paid. Any applicable refund will be considered in light of the reason for cancellation and whether delivery services or costs have already been incurred.',
    ],
  },
  {
    number: 9,
    id: 'section-9',
    title: 'Failed Delivery and Refused Orders',
    topic: 'delivery',
    bullets: [
      'Customers are responsible for providing a correct address and reachable phone number and for being available to receive the order.',
      'If a customer refuses to receive an order, does not accept delivery, or cannot be reached because of incorrect or unavailable contact details, the customer is responsible for the delivery-related costs arising from the failed delivery.',
      'KenoStores may contact the customer to resolve delivery problems, but cannot guarantee that a courier can make repeated delivery attempts.',
      'Further orders may require additional verification where a previous delivery has failed.',
    ],
  },
  {
    number: 10,
    id: 'section-10',
    title: 'Returns and Exchanges',
    topic: 'returns',
    bullets: [
      'KenoStores accepts return or exchange requests only where a product is defective, damaged, or incorrect.',
      'Returns or exchanges are not normally accepted for a change of mind, a preference change, or an issue unrelated to a product defect, damage, or fulfilment error.',
      'Customers must report a suspected defect, damage, or incorrect item within 72 hours of receiving the product.',
      'Customers should contact KenoStores and provide their order details and clear evidence of the issue, such as photographs or a video, when requested.',
      'KenoStores will review each case and decide the appropriate resolution based on the circumstances. A resolution may include a return, exchange, replacement, or another suitable arrangement.',
      'A return or exchange must be approved and coordinated by KenoStores before the customer sends a product back.',
      'KenoStores will pay the delivery costs for an approved return or exchange.',
      'Customers should keep the product, packaging, tags, and included accessories in a safe condition while the case is being reviewed, unless the condition of the product makes this unreasonable.',
      'This policy does not limit any rights that customers may have under applicable law.',
    ],
  },
  {
    number: 11,
    id: 'section-11',
    title: 'Refunds',
    topic: 'returns',
    bullets: [
      'A refund is not automatic merely because a customer reports a problem. KenoStores will review the case and determine an appropriate resolution.',
      'If a refund is approved, KenoStores will communicate the amount and the practical refund arrangement to the customer.',
      'The advance delivery fee is non-refundable when the customer voluntarily cancels an order, as described in Section 7.',
      'Any refund required by applicable law will be handled in accordance with that law.',
    ],
  },
  {
    number: 12,
    id: 'section-12',
    title: 'Product Descriptions, Colours and Measurements',
    topic: 'orders',
    bullets: [
      'KenoStores aims to provide accurate product descriptions, photographs, colours, and measurements.',
      'Minor differences in colour may occur because of lighting, photography, or the display settings of a customer’s device. Such differences are generally uncommon.',
      'Small measurement variations may also occur in clothing or other fashion products because of manufacturing or measurement methods.',
      'Customers should read the product description and available size or measurement information carefully before ordering.',
      'A material difference, defect, damage, or incorrect product should be reported under the return and exchange procedure in Section 10. This section does not exclude claims involving a genuinely incorrect or defective product.',
    ],
  },
  {
    number: 13,
    id: 'section-13',
    title: 'Customer Responsibilities',
    topic: 'orders',
    intro: 'When placing an order, customers agree to:',
    bullets: [
      'Provide their full name, valid phone number, and complete delivery address;',
      'Provide accurate order and delivery information;',
      'Complete the advance delivery-fee payment before dispatch;',
      'Be available, or arrange for an appropriate recipient to be available, to receive the parcel;',
      'Pay the COD product amount when the order is delivered;',
      'Communicate respectfully and cooperate with reasonable order-verification requests; and',
      'Report product problems within the stated 72-hour period.',
    ],
  },
  {
    number: 14,
    id: 'section-14',
    title: 'False Information, Fraud and Misuse',
    topic: 'legal',
    bullets: [
      'Customers must not submit false, misleading, or deliberately incomplete information.',
      'Customers must not use KenoStores’ sales channels for fraudulent orders, harassment, abuse, or other improper activity.',
      'KenoStores may reject or cancel suspicious orders and orders involving false information.',
      'KenoStores may take reasonable steps to protect its business, staff, customers, and delivery partners.',
    ],
  },
  {
    number: 15,
    id: 'section-15',
    title: 'Customer Information and Privacy',
    topic: 'legal',
    bullets: [
      'KenoStores uses customer information for order processing and delivery.',
      'Information collected may include the customer’s name, phone number, delivery address, order details, and relevant payment or delivery records.',
      'KenoStores may share the information necessary to fulfil an order with delivery companies or courier partners, such as the recipient’s name, phone number, and delivery address.',
      'Customer information should not be used for unrelated purposes under this policy.',
      'Customers should avoid sending passwords, PINs, or other unnecessary sensitive information when communicating about an order.',
      'KenoStores will handle customer information subject to applicable privacy and data-protection laws.',
    ],
  },
  {
    number: 16,
    id: 'section-16',
    title: 'Events Outside Our Control',
    topic: 'delivery',
    intro:
      'Delivery or order processing may be delayed or affected by circumstances beyond KenoStores’ reasonable control, including severe weather, natural events, transport disruption, public holidays, strikes, courier interruptions, government restrictions, or communication and infrastructure failures. KenoStores will make reasonable efforts to communicate significant delays or changes when possible.',
  },
  {
    number: 17,
    id: 'section-17',
    title: 'Website Content and Intellectual Property',
    topic: 'legal',
    bullets: [
      'Website text, branding, logos, graphics, photographs, and other content published by KenoStores may be protected by intellectual property laws.',
      'Customers and visitors must not copy, reproduce, republish, distribute, or commercially use KenoStores’ protected content without prior permission, except where permitted by law.',
      'Product names, photographs, and descriptions may belong to their respective owners or suppliers. Their appearance on the website does not mean KenoStores claims ownership of third-party intellectual property.',
    ],
  },
  {
    number: 18,
    id: 'section-18',
    title: 'Limitation and Scope of Responsibility',
    topic: 'legal',
    bullets: [
      'KenoStores will make reasonable efforts to provide accurate product information and coordinate orders and deliveries.',
      'Delivery estimates may be affected by couriers and circumstances outside KenoStores’ control.',
      'KenoStores is not responsible for delays or failures caused by incorrect customer information, a recipient being unavailable, courier restrictions, or events outside its reasonable control.',
      'Nothing in these terms excludes or limits a responsibility or customer right that cannot lawfully be excluded or limited under applicable law.',
    ],
  },
  {
    number: 19,
    id: 'section-19',
    title: 'Changes to These Terms',
    topic: 'legal',
    bullets: [
      'KenoStores may update or revise these Terms and Conditions when necessary.',
      'Updated terms will be published on the KenoStores website.',
      'By placing an order after updated terms have been published, customers accept the updated terms, subject to applicable law.',
      'Customers should review the latest version before placing an order.',
    ],
  },
  {
    number: 20,
    id: 'section-20',
    title: 'Governing Law',
    topic: 'legal',
    intro:
      'These Terms and Conditions are intended to be governed by the laws of Bangladesh. Any dispute will be handled under the applicable laws and competent legal authorities of Bangladesh.',
  },
  {
    number: 21,
    id: 'section-21',
    title: 'Contact KenoStores',
    topic: 'legal',
    intro:
      'For questions about an order, delivery, return, exchange, or these Terms and Conditions, contact KenoStores through the following channels:',
    outro:
      'Please include your name, order details, and a reachable phone number when contacting us about an existing order.',
    isContactSection: true,
  },
  {
    number: 22,
    id: 'section-22',
    title: 'Final Note',
    topic: 'legal',
    intro:
      'These Terms and Conditions apply to purchases made through KenoStores’ website and other official ordering channels. If any provision is found to be unenforceable under applicable law, the remaining provisions will continue to apply to the extent legally permitted.',
    outro: 'Thank you for choosing KenoStores.',
  },
];
