/**
 * The privacy policy text. The Russian version governs; the English one is
 * a translation for buyers who read the UI in another language.
 */
export interface PolicySection {
  heading: string;
  paragraphs: string[];
  items?: string[];
}

export interface PolicyText {
  title: string;
  updated: string;
  sections: PolicySection[];
}

/** The operator: the owner's sole proprietorship (ИП), identified by its tax and registration numbers. */
const OPERATOR_RU = 'Индивидуальный предприниматель Ашрафи Ахмад Зариф (ИНН 772433267315, ОГРНИП 324330000040410)';
const OPERATOR_EN = 'sole proprietor Ashrafi Ahmad Zarif (INN 772433267315, OGRNIP 324330000040410)';
export const PRIVACY_CONTACT_EMAIL = 'zashrafi@bk.ru';

const ru: PolicyText = {
  title: 'Политика конфиденциальности',
  updated: 'Редакция от 19 октября 2026 г.',
  sections: [
    {
      heading: '1. Общие положения',
      paragraphs: [
        `Настоящая политика описывает, как ${OPERATOR_RU} (далее — Оператор) обрабатывает персональные данные пользователей сайта naas-zarify.shop и мобильного приложения Naas-Zarify (далее — Сервис). Сервис предназначен для оптовых закупок представителями бизнеса: индивидуальными предпринимателями и организациями.`,
        'Политика составлена в соответствии с Федеральным законом от 27.07.2006 № 152-ФЗ «О персональных данных». Используя Сервис, вы подтверждаете, что ознакомились с политикой; регистрируясь, вы даёте согласие на обработку данных в описанных ниже целях.',
      ],
    },
    {
      heading: '2. Какие данные мы обрабатываем',
      paragraphs: ['В зависимости от того, как вы пользуетесь Сервисом, Оператор обрабатывает:'],
      items: [
        'данные учётной записи: адрес электронной почты, пароль (хранится только в виде необратимого хеша), имя, телефон, язык и валюта интерфейса;',
        'данные компании покупателя: наименование, ИНН/УНП, КПП, ОГРН, юридический адрес, ФИО руководителя — введённые вами или полученные из государственных реестров (ЕГРЮЛ/ЕГРИП, реестр МНС Республики Беларусь) по указанному вами ИНН/УНП;',
        'адреса доставки, включая название склада или магазина, почтовый адрес и, если вы их указали, координаты точки на карте;',
        'сведения о заказах и платежах: состав, суммы, статусы, способ оплаты и реквизиты банковского перевода. Данные банковских карт Сервис не получает и не хранит;',
        'переписку с менеджером в чате Сервиса;',
        'технические данные: IP-адрес, тип устройства и операционной системы, идентификатор push-уведомлений (если вы разрешили уведомления), журналы запросов.',
      ],
    },
    {
      heading: '3. Цели и основания обработки',
      paragraphs: ['Данные обрабатываются для:'],
      items: [
        'создания учётной записи и исполнения договора: оформления, оплаты и доставки заказов, связи по заказам (ст. 6 ч. 1 п. 5 152-ФЗ);',
        'проверки статуса покупателя как субъекта предпринимательской деятельности;',
        'отправки уведомлений о статусе заказов и сообщений менеджера;',
        'обеспечения безопасности Сервиса и предотвращения злоупотреблений;',
        'выполнения требований законодательства о бухгалтерском и налоговом учёте.',
      ],
    },
    {
      heading: '4. Кому передаются данные',
      paragraphs: [
        'Оператор не продаёт персональные данные и не передаёт их для рекламы. Данные передаются только лицам, которые необходимы для работы Сервиса:',
      ],
      items: [
        'хостинг-провайдеру, серверы которого находятся на территории Российской Федерации (Selectel);',
        'сервису стандартизации адресов и проверки реквизитов DaData (ООО «Дадата», Россия): передаются вводимый вами адрес и ИНН;',
        'сервису Яндекс Карты — при использовании карты для выбора точки доставки передаются координаты выбранной точки;',
        'транспортным компаниям и курьерам — название получателя, адрес и телефон для доставки заказа;',
        'платёжным провайдерам — при оплате онлайн, в объёме, необходимом для проведения платежа;',
        'государственным органам — в случаях, предусмотренных законом.',
      ],
    },
    {
      heading: '5. Хранение и защита',
      paragraphs: [
        'Персональные данные граждан Российской Федерации хранятся в базах данных, находящихся на территории Российской Федерации. Данные хранятся, пока существует учётная запись, а сведения о заказах и платежах — в течение сроков, установленных законодательством о бухгалтерском учёте (не менее пяти лет).',
        'Соединение с Сервисом защищено протоколом HTTPS, пароли хранятся в виде хеша, доступ сотрудников к данным ограничен служебной необходимостью.',
      ],
    },
    {
      heading: '6. Файлы cookie и данные на устройстве',
      paragraphs: [
        'Сайт и приложение сохраняют на вашем устройстве только то, что нужно для работы: токены входа, выбранные язык, валюту и тему оформления, список избранных товаров и содержимое корзины. Рекламные и аналитические трекеры не используются.',
      ],
    },
    {
      heading: '7. Ваши права',
      paragraphs: ['Вы вправе:'],
      items: [
        'получить сведения об обработке ваших данных и их копию;',
        'уточнить, исправить или дополнить данные — в разделе «Профиль» или по запросу;',
        'отозвать согласие и удалить учётную запись — самостоятельно в приложении или на сайте («Настройки» → «Удалить аккаунт», naas-zarify.shop/account/delete) либо по запросу. Удаляются все персональные данные, кроме сведений о завершённых заказах и реквизитов покупателя-организации или индивидуального предпринимателя по ним (для ИП — в том числе его ФИО и ИНН), которые Оператор обязан хранить по закону о бухгалтерском учёте; незавершённые заказы (в работе, не оплаченные полностью или с платежом в обработке) нужно сначала завершить или отменить;',
        'отключить уведомления в настройках устройства;',
        'обжаловать действия Оператора в Роскомнадзоре или в суде.',
      ],
    },
    {
      heading: '8. Контакты',
      paragraphs: [
        `Запросы, связанные с персональными данными, направляйте на ${PRIVACY_CONTACT_EMAIL}. Оператор отвечает в течение 10 рабочих дней.`,
        'Оператор может изменять политику; новая редакция публикуется на этой странице с указанием даты.',
      ],
    },
  ],
};

const en: PolicyText = {
  title: 'Privacy policy',
  updated: 'Version of 19 October 2026',
  sections: [
    {
      heading: '1. General',
      paragraphs: [
        `This policy explains how ${OPERATOR_EN} (the Operator) processes the personal data of users of the website naas-zarify.shop and the Naas-Zarify mobile app (the Service). The Service is for wholesale purchases by businesses: sole proprietors and companies.`,
        'The policy follows Federal Law No. 152-FZ of the Russian Federation “On personal data”. By using the Service you confirm that you have read this policy; by registering you consent to the processing described below. The Russian text governs in case of discrepancy.',
      ],
    },
    {
      heading: '2. Data we process',
      paragraphs: ['Depending on how you use the Service, the Operator processes:'],
      items: [
        'account data: email address, password (stored only as a one-way hash), name, phone, interface language and currency;',
        'buyer company data: name, tax number (INN/UNP), KPP, OGRN, registered address, head’s name, as entered by you or retrieved from state registers (EGRUL/EGRIP, the register of the Ministry of Taxes of Belarus) by the tax number you provide;',
        'delivery addresses, including the warehouse or shop name, the postal address and, if you set them, the coordinates of a point on the map;',
        'order and payment records: items, amounts, statuses, payment method and bank-transfer details. The Service never receives or stores card numbers;',
        'your chat messages with the manager;',
        'technical data: IP address, device and OS type, push-notification identifier (if you allowed notifications), request logs.',
      ],
    },
    {
      heading: '3. Purposes and legal grounds',
      paragraphs: ['Data is processed to:'],
      items: [
        'create your account and perform the contract: placing, paying for and delivering orders, communicating about them;',
        'verify that the buyer is a business;',
        'send order-status notifications and manager messages;',
        'keep the Service secure and prevent abuse;',
        'meet accounting and tax obligations.',
      ],
    },
    {
      heading: '4. Who receives the data',
      paragraphs: ['The Operator does not sell personal data and does not share it for advertising. Data goes only to parties needed to run the Service:'],
      items: [
        'the hosting provider, whose servers are in the Russian Federation (Selectel);',
        'the address-standardisation and company-register service DaData (Russia): the address you type and the tax number you enter;',
        'Yandex Maps, when you use the map to pin a delivery point: the coordinates of that point;',
        'carriers and couriers: the recipient name, address and phone needed to deliver the order;',
        'payment providers, when paying online, to the extent needed for the payment;',
        'state authorities where the law requires it.',
      ],
    },
    {
      heading: '5. Storage and security',
      paragraphs: [
        'Personal data of Russian citizens is stored in databases located in the Russian Federation. Data is kept while the account exists; order and payment records are kept for the periods set by accounting law (at least five years).',
        'Connections use HTTPS, passwords are hashed and staff access is limited to what their work requires.',
      ],
    },
    {
      heading: '6. Cookies and on-device data',
      paragraphs: [
        'The website and the app store on your device only what they need to work: sign-in tokens, the chosen language, currency and theme, your favourites and your cart. No advertising or analytics trackers are used.',
      ],
    },
    {
      heading: '7. Your rights',
      paragraphs: ['You may:'],
      items: [
        'ask what data about you is processed and get a copy;',
        'correct or complete your data in the Profile section or on request;',
        'withdraw consent and delete your account — yourself in the app or on the website (Settings → Delete account, naas-zarify.shop/account/delete) or on request. All personal data is deleted except the records of completed orders and the requisites on them of a buyer that is a company or a sole proprietor (for a sole proprietor, including their name and tax number), which accounting law requires the Operator to keep; unfinished orders (in progress, not fully paid or with a payment pending) have to be finished or cancelled first;',
        'turn notifications off in the device settings;',
        'complain to Roskomnadzor or a court.',
      ],
    },
    {
      heading: '8. Contact',
      paragraphs: [
        `Send personal-data requests to ${PRIVACY_CONTACT_EMAIL}. The Operator answers within 10 business days.`,
        'The Operator may update this policy; the new version is published on this page with its date.',
      ],
    },
  ],
};

export const PRIVACY_POLICY: Record<'ru' | 'en', PolicyText> = { ru, en };
