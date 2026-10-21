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
  /** Region of registration (subject code 33 in the ОГРНИП). */
  region: 'Владимирская область, Российская Федерация',
  /** Requests about personal data, claims and notices. */
  email: 'zashrafi@bk.ru',
} as const;

/**
 * The developer who publishes the app in RuStore under its own developer
 * account and maintains the Service on the operator's instructions. Named in
 * the documents so the store's publisher and the operator visibly match up.
 */
export const LEGAL_DEVELOPER = {
  fullName: 'Индивидуальный предприниматель Куликов Александр Викторович',
  shortName: 'ИП Куликов А. В.',
  inn: '770771074343',
} as const;

/** "ИП … (ИНН …, ОГРНИП …)" — how the documents introduce the operator. */
export const LEGAL_OPERATOR_LINE =
  `${LEGAL_OPERATOR.fullName} (ИНН ${LEGAL_OPERATOR.inn}, ОГРНИП ${LEGAL_OPERATOR.ogrnip})`;

/** Last block of every document: who the operator is and how to reach them. */
export const LEGAL_REQUISITES: string[] = [
  LEGAL_OPERATOR.fullName,
  `ИНН ${LEGAL_OPERATOR.inn}`,
  `ОГРНИП ${LEGAL_OPERATOR.ogrnip}`,
  `Место регистрации: ${LEGAL_OPERATOR.region}`,
  `Электронная почта: ${LEGAL_OPERATOR.email}`,
  `Сайт: ${LEGAL_SITE_URL}`,
];
