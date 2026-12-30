// The operator of the Service: the owner's sole proprietorship (ИП). Every
// legal document quotes these constants, so a change of address or contact is
// one edit here plus a new edition date on the documents it touches.

export const LEGAL_SITE_URL = 'https://naas-zarify.shop';

export const LEGAL_OPERATOR = {
  /** Full name as the register (ЕГРИП) knows it. */
  fullName: 'Индивидуальный предприниматель Ашрафи Ахмад Зариф',
  shortName: 'ИП Ашрафи Ахмад Зариф',
  inn: '772433267315',
  ogrnip: '324330000040410',
  /** Address of registration: also the postal address for requests and claims (152-ФЗ art. 9 ч. 4). */
  address: '601235, Российская Федерация, Владимирская область, Камешковский район, деревня Арефино, д. 51',
  /** Requests about personal data, claims and notices. */
  email: 'zashrafi@bk.ru',
} as const;

/** "ИП … (ИНН …, ОГРНИП …)" — how the documents introduce the operator. */
export const LEGAL_OPERATOR_LINE =
  `${LEGAL_OPERATOR.fullName} (ИНН ${LEGAL_OPERATOR.inn}, ОГРНИП ${LEGAL_OPERATOR.ogrnip})`;

/** Last block of every document: who the operator is and how to reach them. */
export const LEGAL_REQUISITES: string[] = [
  LEGAL_OPERATOR.fullName,
  `ИНН ${LEGAL_OPERATOR.inn}`,
  `ОГРНИП ${LEGAL_OPERATOR.ogrnip}`,
  `Адрес: ${LEGAL_OPERATOR.address}`,
  `Электронная почта: ${LEGAL_OPERATOR.email}`,
  `Сайт: ${LEGAL_SITE_URL}`,
];
